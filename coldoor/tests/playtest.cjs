// 開冷門自動試玩：node coldoor/tests/playtest.cjs [截圖資料夾]（要有 playwright；NODE_PATH=$(npm root -g)）
// 六種玩家：新手、急躁、收集控、搗蛋、手機休閒（橫拿、中途關掉）、硬核（一直賭），另外檢查鍵盤打開的版面、注音選字、網路壞掉。
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), out = process.argv[2];
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', txt: 'text/plain' };
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + what); };
(async () => {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    fs.readFile(path.join(root, p), (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': (TYPE[p.split('.').pop()] || 'application/octet-stream') + ';charset=utf-8' }); r.end(d); });
  });
  await new Promise((r) => srv.listen(0, r));
  const base = `http://localhost:${srv.address().port}/coldoor/`;
  const b = await chromium.launch();
  const T0 = Date.parse('2026-12-30T04:00:00Z'); // 第 3 天中午
  const C = await import('file://' + path.join(root, 'coldoor/js/core.js'));
  const rd = (f) => fs.readFileSync(path.join(root, 'coldoor/data', f), 'utf8');
  const bank = C.BANKS.flatMap((f) => C.parseBank(rd(f))).concat(C.derive(rd('derived.txt'), C.parseSets(rd('sets.txt'))));
  const doors = (n) => C.doorsOfDay(n, JSON.parse(rd('days.json')), bank);
  const ans = (d, t) => (d.items.find((x) => x.t === t) || d.items[d.items.length - 1]).names[0];
  async function phone(size = { width: 390, height: 664 }, q = '', ctx = null) {
    const c = ctx || await b.newContext({ viewport: size, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
    const p = await c.newPage(); p.errs = [];
    p.on('pageerror', (e) => p.errs.push(e.message));
    await p.route(/firebasedatabase|identitytoolkit|securetoken/, (r) => r.abort());
    await p.route(/js\/shop_count\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const hit = (c) => (window.__hits = window.__hits || []).push(c);' }));
    await p.clock.install({ time: T0 });
    await p.goto(base + q); await p.waitForFunction(() => document.getElementById('app').dataset.screen !== 'load');
    return p;
  }
  const shot = (p, n) => (out ? p.screenshot({ path: path.join(out, n + '.png') }) : null);
  const type = async (p, t) => { await p.fill('#inp', t); await p.click('#push'); };
  const opened = (p) => p.waitForSelector('#verdict:not([hidden])');
  const inside = (p, sels) => p.evaluate((l) => l.filter((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return true; const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }), sels);
  const D3 = doors(3);

  console.log('新手：答錯、讓時間走完、看說明');
  let p = await phone();
  check((await inside(p, ['.neon', '#start', '#h-note', '#street'])).length === 0, '首頁全部看得到');
  await p.click('#help'); check(await p.isVisible('#sheet'), '說明打得開'); await shot(p, 'help'); await p.click('#sheet-x');
  await p.click('#start');
  check(await p.evaluate(() => document.activeElement.id) === 'inp', '一敲門就能打字');
  check((await p.textContent('#p-q')) === D3[0].q, '第 3 天第 1 題正確');
  await type(p, '外星人罐頭'); check(/不在我們的名單/.test(await p.textContent('#msg')), '答錯有說明'); check(await p.inputValue('#inp') === '', '答錯會清空');
  await p.clock.runFor(31000); await opened(p);
  check((await p.textContent('#v-score')) === '+0', '時間到是 0 分'); await shot(p, 'timeout');
  await p.click('#next'); await p.fill('#inp', ans(D3[1], 2)); await p.clock.runFor(31000); await opened(p);
  await p.clock.runFor(1500);
  check((await p.textContent('#v-score')) === '+25', '字打對了、來不及按也算');
  check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join());

  console.log('急躁：連點、連按 Enter');
  p = await phone(); await p.evaluate(() => { const s = document.getElementById('start'); s.click(); s.click(); });
  for (let i = 0; i < 5; i++) {
    await p.fill('#inp', ans(D3[i], 1));
    await p.evaluate(() => { const b = document.getElementById('push'); b.click(); b.click(); b.click(); document.getElementById('next').click(); });
    await p.clock.runFor(2500); await opened(p);
    await p.evaluate(() => { const n = document.getElementById('next'); n.click(); n.click(); n.click(); });
    await p.clock.runFor(300);
  }
  await p.clock.runFor(1500);
  check(await p.isVisible('#s-end') && (await p.textContent('#e-score')) === '25', '連點不會跳題或重複算（5 題熱門＝25）');
  check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join());

  console.log('硬核：全部賭一次再推，最冷的不能再賭');
  p = await phone(); await p.click('#start');
  await type(p, ans(D3[0], 3)); await p.clock.runFor(2500); await opened(p); await p.click('#again');
  await type(p, ans(D3[0], 3)); check(/剛剛答過/.test(await p.textContent('#msg')), '同一個答案不能再用');
  await type(p, ans(D3[0], 5)); await p.clock.runFor(2500); await opened(p); await p.clock.runFor(1000);
  check((await p.textContent('#v-score')) === '+100' && await p.isHidden('#again'), '賭贏拿 100，而且不能再賭');
  await p.click('#next'); await type(p, ans(D3[1], 4)); await p.clock.runFor(2500); await opened(p); await p.click('#again');
  await p.clock.runFor(16000); await opened(p); check((await p.textContent('#v-score')) === '+0', '賭輸歸零（15 秒）'); await shot(p, 'lost');
  await p.click('#next');
  for (let i = 2; i < 5; i++) { await type(p, ans(D3[i], 5)); await p.clock.runFor(2500); await opened(p); await p.click('#next'); }
  await p.clock.runFor(1500); check((await p.textContent('#e-score')) === '400', '總分 400'); await shot(p, 'end');
  await p.click('#sh-copy'); await p.clock.runFor(100);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  check(/第 3 天[\s\S]*400 號[\s\S]*🧊⬛🧊🧊🧊[\s\S]*\?d=3&v=400/.test(clip), '複製的成績正確');
  await p.click('#sh-pic'); await p.waitForSelector('#sh-img:not([hidden])', { timeout: 15000 });
  if (out) fs.writeFileSync(path.join(out, 'card.png'), Buffer.from(await p.evaluate(async () => { const a = new Uint8Array(await (await fetch(document.getElementById('sh-img').src)).arrayBuffer()); return Array.from(a); })));
  check(await p.evaluate(() => { const i = document.getElementById('sh-img'); return i.decode().then(() => i.naturalWidth === 1080 && i.naturalHeight === 1350); }), '成績圖做得出來');
  await p.evaluate(() => document.querySelectorAll('#e-list details').forEach((d) => { d.open = true; }));
  check((await p.getAttribute('#pack', 'href')) === '?pack=weiya' && await p.getAttribute('#eo-go', 'href') === 'box/#packs' && /整桌掃碼/.test(await p.textContent('#eo-t')) && await p.isHidden('#e-say'), '每日題結果有尾牙包入口，題目盒連到八包介紹'); await p.evaluate(() => document.querySelector('#e-next').scrollIntoView()); await shot(p, 'next');
  check((await p.locator('#e-list .more p').count()) >= 20, '每題都看得到其他答案'); await p.evaluate(() => document.querySelector('#e-list').scrollIntoView()); await shot(p, 'list');
  check(await p.evaluate(() => document.getElementById('s-end').scrollWidth <= innerWidth), '結果頁沒有左右超出');

  console.log('收集控：重開還在、補舊的門、連續天數、題目包');
  const ctx = p.context();
  let q = await phone(null, '', ctx); check((await q.textContent('#e-score')) === '400', '重新打開還是今天的成績');
  await q.click('#old'); check((await q.locator('#sheet .days a').count()) === 2, '第 1、2 天可以補'); await shot(q, 'old');
  await q.click('#sheet .days a >> nth=0'); await q.waitForSelector('#start'); await q.waitForFunction(() => document.getElementById('app').dataset.screen === 'home');
  await q.click('#start'); check((await q.textContent('#p-q')) === doors(2)[0].q, '補的是第 2 天的題目');
  q = await phone(null, '?pack=cny', ctx); check(/圍爐包/.test(await q.textContent('#h-note')), '題目包打得開');
  await q.click('#start'); for (let i = 0; i < 5; i++) { await q.click('#skip'); await q.click('#next'); }
  check((await q.textContent('#e-score')) === '0' && /pack%3Dcny/.test(await q.getAttribute('#sh-line', 'href')), '題目包全跳過是 0 分，分享連結帶題目包');
  check(await q.getAttribute('#eo-go', 'href') === 'box/#buy' && /40 題都跟這包不同/.test(await q.textContent('#eo-t')), '免費包玩完看得到買一盒');
  await q.click('#old'); check(await q.isVisible('#start'), '題目包可以再玩一次');
  check(q.errs.length === 0, '沒有程式錯誤 ' + q.errs.join());

  console.log('題目盒入口：位置、計數');
  const hits = (x) => x.evaluate(() => (window.__hits || []).join());
  const noGo = (x) => x.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }));
  for (const [w, h] of [[390, 844], [390, 664], [320, 480], [844, 340], [1366, 700]]) {
    q = await phone({ width: w, height: h }); await noGo(q); await q.waitForTimeout(800); await shot(q, `home-${w}x${h}`);
    if (h === 480) { await q.clock.runFor(1500); check((await hits(q)) === '', '小手機還沒滑到入口，不算看到'); }
    await q.locator('#h-offer a').scrollIntoViewIfNeeded(); await q.evaluate(() => document.getElementById('s-home').scrollTo(0, 9999)); await q.waitForTimeout(150);
    check(!(await inside(q, ['#h-offer a'])).length, `${w}×${h} 首頁滑得到題目盒入口`);
    await q.clock.runFor(1100); await q.click('#h-offer a'); await q.waitForTimeout(50); check((await hits(q)) === 'cdhomev,cdhomego', '首頁入口記到看到和點了');
    await q.evaluate(() => { document.getElementById('s-home').scrollTop = 0; });
    await q.click('#start'); for (let i = 0; i < 5; i++) { await q.click('#skip'); await q.click('#next'); }
    await q.clock.runFor(1500); await q.waitForTimeout(900); await shot(q, `end-${w}x${h}`);
    check(!(await inside(q, ['#eo-go'])).length, `${w}×${h} 結算不用滑就看到題目盒按鈕（上緣 ${await q.evaluate(() => Math.round(document.getElementById('eo-go').getBoundingClientRect().top))}）`);
    await q.clock.runFor(1100); await q.click('#eo-go'); await q.waitForTimeout(50); check((await hits(q)) === 'cdhomev,cdhomego,cddayv,cddaygo', '每日結算記到看到和點了');
    check(!q.errs.length, '沒有程式錯誤 ' + q.errs.join()); await q.context().close();
  }
  q = await phone({ width: 390, height: 844 }, '?pack=weiya'); await q.click('#start'); for (let i = 0; i < 5; i++) { await q.click('#skip'); await q.click('#next'); }
  await q.clock.runFor(1500); await q.waitForTimeout(900); await q.clock.runFor(1100); check((await hits(q)) === 'cdpackv', '尾牙包結算用自己的代號'); await shot(q, 'end-weiya'); await q.context().close();
  q = await phone(undefined, '?pack=wedding'); check(await q.isHidden('#h-offer'), '買家連結少一段時，不推銷'); await q.context().close();

  console.log('搗蛋：亂改網址、壞掉的存檔、奇怪的字');
  for (const u of ['?d=99999&v=9999', '?d=-1&v=<b>', '?pack=../../x', '?pack=nope', '?d=abc']) {
    q = await phone(undefined, u); check(await q.isVisible('#start') && await q.isHidden('#h-friend') && !q.errs.length, u + ' 照常是今天的門'); await q.context().close();
  }
  q = await phone(); await q.evaluate(() => localStorage.setItem('coldoor-v1', '{"d3":{"r":[{"t":99},{"t":"x"},null,5]}}')); await q.reload(); await q.waitForSelector('#start'); check(!q.errs.length, '存檔壞掉照樣能玩');
  await q.click('#start');
  for (const s of ['<img src=x onerror=alert(1)>', '    ', '🧊🧊', '。。。', 'a'.repeat(60), '__proto__', 'constructor']) await type(q, s);
  await type(q, 'ㄏㄨㄛ'); check(/注音/.test(await q.textContent('#msg')), '注音沒選字會提醒');
  check(!(await q.locator('#msg img').count()) && !q.errs.length, '奇怪的字不會出事');
  await q.click('#home'); check(await q.isVisible('#sheet'), '玩到一半按首頁會先問'); await q.click('#sheet-x');
  check(await q.evaluate(() => document.activeElement.id) === 'inp', '回來可以繼續打字');

  console.log('注音選字：選字的 Enter 不會送出');
  q = await phone(); await q.click('#start'); await q.fill('#inp', '貢');
  await q.evaluate(() => { const i = document.getElementById('inp'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true })); document.getElementById('form').requestSubmit(); });
  check((await q.textContent('#msg')) === '' && (await q.inputValue('#inp')) === '貢', '沒有誤送出');
  await q.fill('#inp', ans(D3[0], 1)); await q.clock.runFor(100); await q.press('#inp', 'Enter'); await q.clock.runFor(2500); await opened(q); check(true, '選完再按 Enter 正常送出');

  console.log('手機休閒：各種螢幕、鍵盤打開、玩到一半關掉');
  for (const [w, h] of [[390, 664], [360, 560], [320, 480], [430, 800], [844, 340], [667, 320], [820, 1100], [1366, 700]]) {
    q = await phone({ width: w, height: h });
    const all = [...await inside(q, ['.neon', '#start', '#street', '#h-note'])];
    await q.click('#start'); await q.clock.runFor(900); all.push(...await inside(q, ['#plate', '#doorway', '#inp', '#push', '#skip', '#help']));
    if (out) await shot(q, `play-${w}x${h}`);
    await type(q, ans(D3[0], 4)); await q.clock.runFor(2500); await opened(q); await q.waitForTimeout(500); all.push(...await inside(q, ['#plate', '#doorway', '#again', '#next', '#v-tip']));
    if (out) await shot(q, `open-${w}x${h}`);
    check(all.length === 0, `${w}×${h} 全部看得到 ${all.join(' ')}`); await q.context().close();
  }
  for (const [w, h, k] of [[390, 664, 350], [360, 560, 290], [320, 480, 230], [844, 340, 150]]) {
    q = await phone({ width: w, height: h }); await q.click('#start'); await q.setViewportSize({ width: w, height: k }); await q.clock.runFor(500);
    check(await q.evaluate(() => document.getElementById('app').classList.contains('kb')), `${w}×${h} 鍵盤打開有換版面`);
    const need = w > h || k < 275 ? ['#plate', '#inp', '#push'] : ['#plate', '#doorway', '#inp', '#push', '#sec'];
    await q.waitForTimeout(100); const m = await inside(q, need); await shot(q, `kb-${w}`); check(!m.length, `鍵盤打開還剩 ${k} 高，題目和輸入框都在 ${m.join(' ')}`);
    await q.context().close();
  }
  q = await phone(); await q.click('#start'); await type(q, ans(D3[0], 2)); await q.clock.runFor(2500); await opened(q); await q.click('#next'); await q.reload(); await q.waitForFunction(() => document.getElementById('app').dataset.screen === 'home');
  check(/第 2 扇/.test(await q.textContent('#start')), '關掉再開，從第 2 扇接著玩');
  q = await phone(undefined, '?d=3&v=330'); check(/330 號/.test(await q.textContent('#h-friend')), '朋友的連結看得到他住幾號'); await shot(q, 'friend');

  console.log('網路壞掉');
  { const c = await b.newContext(); const x = await c.newPage(); await x.route(/bank-2/, (r) => r.abort()); await x.goto(base); await x.waitForTimeout(800); check(/沒有載下來/.test(await x.textContent('#load-msg')), '題庫載不到會說明'); }
  { const c = await b.newContext(); const x = await c.newPage(); await x.route(/mini\/|googleapis|gstatic/, (r) => r.abort()); await x.goto(base); await x.waitForSelector('#start:visible'); await x.click('#start'); check(await x.isVisible('#inp'), '計數和字型載不到照樣能玩'); }
  await b.close(); srv.close();
  console.log(bad ? `\n${bad} 項沒過` : '\n全部通過'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
