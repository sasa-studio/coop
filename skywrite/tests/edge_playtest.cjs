// 瀏覽器小檢查：真的手指觸控、亂畫、二選一、輸了重來、轉方向、魔王畫面。約 40 秒。
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..', '..'), OUT = process.env.SHOT || '/tmp/skyshots'; fs.mkdirSync(OUT, { recursive: true });
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp' };
(async () => {
  let fail = 0; const ck = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) fail++; };
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.on('listening', r));
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e))); await p.route(/^https?:\/\/(?!127)/, (r) => r.abort());
  await p.goto(`http://127.0.0.1:${srv.address().port}/skywrite/?test`); await p.waitForSelector('body[data-ready]'); await p.tap('#btn-start');
  const cdp = await ctx.newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
  const box = await p.evaluate(() => { const [x, y, s] = __sky.box(), g = __sky.G; return [x + g.x, y + g.y, s]; });
  const draw = async (S) => { for (const s of S) { const q = s.map(([x, y]) => [box[0] + x * box[2], box[1] + y * box[2]]); await touch('touchStart', [q[0]]); for (const a of q.slice(1)) await touch('touchMove', [a]); await touch('touchEnd', []); } };
  const casts = () => p.evaluate(() => __sky.sim.S.stats.casts), FIRE = [[[0.2, 0.3], [0.28, 0.5]], [[0.8, 0.25], [0.7, 0.45]], [[0.5, 0.05], [0.48, 0.5], [0.3, 0.8], [0.1, 0.98]], [[0.5, 0.5], [0.7, 0.8], [0.95, 0.98]]];
  await p.waitForTimeout(300); await draw(FIRE); await p.waitForFunction(() => __sky.sim.S.stats.casts === 1, null, { timeout: 4000 }).catch(() => {}); ck(await casts() === 1, '手指寫「火」會放出來');
  // 三筆畫完的日（連筆：橫折和底橫一筆帶過）
  await p.waitForTimeout(600); await draw([[[0.25, 0.05], [0.25, 0.95]], [[0.25, 0.05], [0.8, 0.05], [0.8, 0.95], [0.25, 0.95]], [[0.25, 0.5], [0.8, 0.5]]]); await p.waitForTimeout(1700);
  ck(await p.evaluate(() => __sky.sim.S.known.has('日') || !document.querySelector('#ask').hidden), '連筆寫的「日」認得出來'); await p.evaluate(() => document.querySelector('#btn-wipe').click());
  let n = await casts(); await draw([[[0, 0], [1, 1], [0, 1], [1, 0], [0.5, 0.2], [0.1, 0.7]], [[0.9, 0.9], [0.1, 0.4], [0.8, 0.1]]]); await p.waitForTimeout(2300); ck(await casts() === n, '亂畫不會放魔法');
  ck((await p.textContent('#tip')).includes('再寫一次') || await p.evaluate(() => !document.querySelector('#ask').hidden), '亂畫會提示再寫一次'); await p.evaluate(() => document.querySelector('#btn-wipe').click());
  await touch('touchStart', [[box[0] + 9, box[1] + 9]]); await touch('touchEnd', []); await p.waitForTimeout(1900); ck(await casts() === n, '手滑點一下不算');
  await p.tap('#chips button:nth-child(4)'); await p.waitForTimeout(3800); await p.screenshot({ path: OUT + '/edge_ghost.png' });
  await p.setViewportSize({ width: 844, height: 340 }); await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/edge_land.png' }); await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(400);
  await p.evaluate(() => { __sky.known(); __sky.wave(7); }); await p.waitForTimeout(7000); await p.screenshot({ path: OUT + '/edge_boss.png' });
  await p.evaluate(() => { __sky.wave(6); __sky.hearts(1); }); await p.waitForTimeout(7500); await p.screenshot({ path: OUT + '/edge_near.png' });
  await p.waitForSelector('#lose.on', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(600); await p.screenshot({ path: OUT + '/edge_lose.png' }); ck(await p.locator('#lose.on').count() === 1, '沒寫字會輸，出現重來畫面');
  await p.tap('#btn-retry'); await p.waitForTimeout(300); ck(await p.evaluate(() => __sky.sim.S.wave === 6 && __sky.sim.S.hearts === 5 && __sky.mode === 'play'), '從同一波滿血重來');
  ck(!errs.length, '沒有程式錯誤 ' + [...new Set(errs)].join('；')); await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
