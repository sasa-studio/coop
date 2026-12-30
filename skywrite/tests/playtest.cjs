// 瀏覽器試玩：真的用滑鼠／手指在玻璃上寫字（字形來自 KanjiVG，加手抖），從頭打到贏。
// 用法：node skywrite/tests/playtest.cjs [phone|small|land|desk]；圖存到 SHOT（預設 /tmp/skyshots）
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), OUT = process.env.SHOT || '/tmp/skyshots'; fs.mkdirSync(OUT, { recursive: true });
const KV = JSON.parse(fs.readFileSync(path.join(__dirname, 'kanjivg_strokes.json')));
const VP = { phone: [390, 664, true], small: [360, 560, true], land: [844, 340, true], desk: [1280, 720, false] };
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.webp': 'image/webp' };
(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VP); let fail = 0;
  const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.on('listening', r)); const base = `http://127.0.0.1:${srv.address().port}/skywrite/?test`;
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await Promise.all(names.map(async (n) => {
    const [w, h, touch] = VP[n], ck = (ok, t) => { console.log(`${ok ? '✓' : '✗'} ${n}：${t}`); if (!ok) fail++; };
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(String(e))); await p.route(/^https?:\/\/(?!127)/, (r) => { const u = r.request().url(); if (!/fonts\.g/.test(u)) return r.abort(); try { r.fulfill({ body: cp.execFileSync('curl', ['-sL', '--max-time', '20', '-A', 'Mozilla/5.0 Chrome/130', u], { maxBuffer: 3e7 }), headers: { 'access-control-allow-origin': '*', 'content-type': /css2/.test(u) ? 'text/css' : 'font/woff2' } }); } catch { r.abort(); } });
    const shot = (k) => p.screenshot({ path: `${OUT}/${n}_${k}.png` });
    await p.goto(base); await p.waitForSelector('body[data-ready]'); await p.waitForTimeout(2600); await shot('0title');
    ck(await p.evaluate(() => { const r = document.querySelector('#btn-start').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), '開始按鈕不用捲就看得到');
    await p.click('#btn-start');
    const ask = { n: 0 };
    const write = async (ch, jit = 1.5) => {
      const box = await p.evaluate(() => { const [x, y, s] = __sky.box(), q = __sky.G, r = document.querySelector('#cv').getBoundingClientRect(); return [x + q.x + r.left, y + q.y + r.top, s]; });
      const S = KV[ch], X = S.flat().map((a) => a[0]), Y = S.flat().map((a) => a[1]), x0 = Math.min(...X), y0 = Math.min(...Y), k = box[2] / Math.max(Math.max(...X) - x0, Math.max(...Y) - y0);
      for (const s of S) { const dx = (Math.random() - 0.5) * 9, dy = (Math.random() - 0.5) * 9, q = s.map((a) => [box[0] + (a[0] - x0) * k + dx + (Math.random() - 0.5) * jit, box[1] + (a[1] - y0) * k + dy + (Math.random() - 0.5) * jit]); await p.mouse.move(q[0][0], q[0][1]); await p.mouse.down(); for (let i = 2; i < q.length; i += 3) await p.mouse.move(q[i][0], q[i][1]); await p.mouse.move(...q[q.length - 1]); await p.mouse.up(); }
      await p.waitForTimeout(40); if (await p.evaluate(() => !document.querySelector('#ask').hidden)) ask.n++;
    };
    const st = () => p.evaluate(() => { const s = __sky.sim.S, e = s.enemies.slice().sort((a, b) => a.z - b.z); return { mode: __sky.mode, phase: s.phase, wave: s.wave, teach: s.teach, casts: s.stats.casts, e: e.map((q) => ({ w: q.weak, z: q.z, wet: q.wet, boss: q.boss })), hearts: s.hearts, wrote: __sky.wrote }; });
    const seen = new Set(), t0 = Date.now(); let s, prev = -1, lost = 0;
    while (Date.now() - t0 < 400000) {
      s = await st(); if (s.mode === 'won' || s.mode === 'result') break;
      if (s.mode === 'lost') { lost++; await p.waitForSelector('#lose.on'); await p.waitForTimeout(700); await shot('lose'); await p.click('#btn-retry'); continue; }
      if (s.wave !== prev && (s.e.length > 1 || (s.wave === 0 && s.e.length))) { prev = s.wave; await p.waitForTimeout(500); await shot('w' + (s.wave + 1)); }
      const e = s.e[0]; if (!e || (e.z > 0.8 && !e.boss)) { await p.waitForTimeout(150); continue; }
      const many = s.e.filter((q) => q.w === '雷').length > 1; const ch = s.teach || (many && !s.e.some((q) => q.wet) ? '雨' : many ? '雷' : e.w);
      await write(ch); if (!seen.has(ch)) await shot('ink_' + ch);
      await p.waitForFunction((k) => __sky.sim.S.stats.casts > k || !document.querySelector('#ask').hidden || __sky.mode !== 'play', s.casts, { timeout: 4000 }).catch(() => {});
      if (await p.evaluate(() => !document.querySelector('#ask').hidden)) { if (ask.n === 1) await shot('ask'); await p.click('#ask button').catch(() => {}); }
      if (!seen.has(ch)) { seen.add(ch); await p.waitForTimeout(170); await shot('cast_' + ch); }
    }
    ck(s.mode === 'won' || s.mode === 'result', `從頭打到贏（${Math.round((Date.now() - t0) / 1000)} 秒，輸 ${lost} 次，寫 ${s.wrote.total} 次、一次認出 ${s.wrote.first} 次）`);
    await p.waitForSelector('#result.on', { timeout: 15000 }); await p.waitForTimeout(900); await shot('result');
    fs.writeFileSync(`${OUT}/${n}_card.png`, Buffer.from(await p.evaluate(async () => { const a = new Uint8Array(await (await fetch(document.querySelector('#card').src)).arrayBuffer()); let t = ''; for (const x of a) t += String.fromCharCode(x); return btoa(t); }), 'base64'));
    ck(await p.locator('.shr-line').count() === 1, '結果頁有分享按鈕'); await p.click('#btn-again'); await p.waitForTimeout(400); await p.click('#btn-pause'); await p.waitForTimeout(600); await shot('pause');
    await p.click('#btn-resume'); ck((await st()).mode === 'play', '暫停後能繼續'); ck(!errs.length, '沒有程式錯誤 ' + [...new Set(errs)].join('；')); await ctx.close();
  }));
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
