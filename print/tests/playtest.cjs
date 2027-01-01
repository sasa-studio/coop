// 自動試玩「印得出來」：node print/tests/playtest.cjs [輸出資料夾]。Gumroad 用假的回應，不會真的扣次數。
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), out = process.argv[2] || '/tmp/print_shots'; fs.mkdirSync(out, { recursive: true });
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', bin: 'application/octet-stream', jpg: 'image/jpeg' };
const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); } else { s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); s.end(b); } }); });
const ok = (c, t) => { console.log((c ? '通過 ' : '失敗 ') + t); if (!c) process.exitCode = 1; };
(async () => {
  await new Promise((r) => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/print/`, br = await chromium.launch();
  for (const [name, vp] of [['desk', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await br.newContext({ viewport: vp, acceptDownloads: true, isMobile: name === 'phone', hasTouch: name === 'phone' }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/404|ERR_FAILED/.test(m.text()) && errs.push(m.text()));
    let uses = 0, state = 'good'; const key = 'ABCDEF01-23456789-ABCDEF01-23456789';
    await ctx.route('https://api.gumroad.com/**', async (r) => {
      const q = new URLSearchParams(r.request().postData()), h = { 'access-control-allow-origin': '*' };
      if (state === 'down') return r.abort();
      if (q.get('license_key') !== key) return r.fulfill({ status: 404, headers: h, json: { success: false } });
      if (q.get('increment_uses_count') === 'true') uses++;
      return r.fulfill({ headers: h, json: { success: true, uses, purchase: { refunded: state === 'refund' } } });
    });
    await p.goto(url); await p.screenshot({ path: `${out}/${name}_1.png` });
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' 首頁沒有左右捲動');
    const idle = () => p.waitForFunction(() => document.querySelector('#busy').hidden && document.querySelector('#checks li'), null, { timeout: 40000 });
    await p.click('[data-sample=card]'); await idle(); ok((await p.locator('#mode').inputValue()) === 'vector' && (await p.locator('#size').inputValue()) === 'card', name + ' 名片範例自動選向量與名片');
    await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}_2.png` });
    ok((await p.locator('.checks li').count()) >= 4 && await p.$$eval('.checks li.fix, .checks li.bad', (e) => e.every((x) => x.querySelector('.does, .todo'))), name + ' 每一項問題都寫了印刷檔會不會修');
    ok(await p.evaluate(() => document.querySelector('#get').getBoundingClientRect().top - document.querySelector('#checks').getBoundingClientRect().bottom < 40), name + ' 購買鈕就在檢查結果下面'); await p.locator('#get').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/${name}_2b.png` });
    if (name === 'phone') ok(!(await p.locator('#more').evaluate((e) => e.open)), '手機先收起細部設定');
    const t0 = Date.now(); await p.click('[data-view=out]'); await idle(); console.log('  描圖', Date.now() - t0, 'ms'); await p.screenshot({ path: `${out}/${name}_3.png` });
    await p.click('#zoom'); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}_4.png` }); await p.click('#big .x');
    // 付款流程
    await p.click('#get'); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${name}_5.png` });
    const fill = async (k) => { await p.fill('#key', k); await p.click('#useKey'); await p.waitForFunction(() => !document.querySelector('#useKey').disabled); return p.textContent('#payMsg'); };
    ok((await fill('abc')).includes('完整'), name + ' 通行碼不完整會說'); ok((await fill('00000000-00000000-00000000-00000000')).includes('查不到'), name + ' 錯的通行碼會說');
    state = 'refund'; ok((await fill(key)).includes('退款'), name + ' 退款過的不能用'); state = 'down'; ok((await fill(key)).includes('連不上'), name + ' 斷線會說、不扣次數'); state = 'good';
    uses = 10; ok((await fill(key)).includes('用完'), name + ' 用完 10 張會擋'); uses = 0;
    let [dl] = await Promise.all([p.waitForEvent('download'), fill(' ' + key.toLowerCase() + ' ')]); await dl.saveAs(`${out}/${name}_card.zip`); ok(uses === 1, name + ' 第一次下載扣 1 張'); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${name}_6.png` }); await p.click('#pay .x');
    // 同一張圖換尺寸不另計
    await p.selectOption('#size', 'a6'); await idle(); await p.click('#get'); [dl] = await Promise.all([p.waitForEvent('download'), p.click('#useKey')]); await dl.saveAs(`${out}/${name}_a6.zip`); ok(uses === 1, name + ' 同一張圖換尺寸不另計'); await p.waitForFunction(() => !document.querySelector('#useKey').disabled); await p.click('#pay .x');
    // 傳單
    await p.click('[data-sample=flyer]'); await p.waitForTimeout(300); await idle(); ok((await p.locator('#mode').inputValue()) === 'photo' && (await p.locator('#size').inputValue()) === 'a4', name + ' 傳單範例自動選照片與 A4');
    if (await p.locator('[data-keep]').count()) { await p.locator('[data-keep]').first().click(); await idle(); ok((await p.locator('#fit').inputValue()) === 'contain' && !(await p.locator('[data-keep]').count()), name + ' 按「完整保留」會直接套用'); await p.locator('#fit').selectOption('cover'); await idle(); } else ok(false, name + ' 傳單範例應該有「完整保留」可按');
    await p.click('[data-view=proof]'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}_7.png` });
    await p.click('#get'); [dl] = await Promise.all([p.waitForEvent('download'), p.click('#useKey')]); await dl.saveAs(`${out}/${name}_flyer.zip`); ok(uses === 2, name + ' 換一張圖再扣 1 張'); await p.waitForFunction(() => !document.querySelector('#useKey').disabled); await p.click('#pay .x');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' 工作區沒有左右捲動');
    await p.click('#a-send'); await p.waitForFunction(() => document.querySelector('#a-msg').textContent); ok((await p.textContent('#a-msg')).includes('信箱'), name + ' 沒填信箱會說');
    await p.screenshot({ path: `${out}/${name}_full.png`, fullPage: true }); ok(!errs.length, name + ' 沒有程式錯誤 ' + errs.slice(0, 3).join(' | ')); await ctx.close();
  }
  // 接單開關：現在頁面寫的狀態和切到另一邊都試（訂單用假回應）。兩頁的開關要一致
  const states = ['index.html', 'logo/index.html'].map((f) => fs.readFileSync(path.join(root, 'print', f), 'utf8').match(/data-orders="(wait|open)"/)[1]); ok(states[0] === states[1], `首頁與 LOGO 教學的接單開關一致（${states}）`);
  for (const st of ['wait', 'open']) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(), orders = [];
    await ctx.route('**/print/', async (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(root, 'print/index.html'), 'utf8').replace(/data-orders="\w+"/, `data-orders="${st}"`) }));
    await ctx.route(/googleapis\.com\/v1|firebasedatabase|firebaseio/, (r) => { const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, u = r.request().url(); if (/orders\//.test(u) && r.request().method() === 'PUT') orders.push(r.request().postDataJSON()); return r.fulfill({ headers: h, json: /signUp/.test(u) ? { idToken: 't', localId: 'u', refreshToken: 'r' } : 1 }); });
    await p.goto(url); ok((await p.locator('#a-note').isVisible()) === (st === 'open') && (await p.locator('#a-send').innerText()).includes(st === 'open' ? '詢問報價' : '通知我'), st + ' 表單內容正確');
    await p.fill('#a-email', 'test@example.com'); await p.click('#a-send'); await p.waitForSelector('#a-msg.good'); const o = orders[0];
    ok(orders.length === 1 && o.plan.startsWith('印得出來：') && o.plan.includes('排隊通知') === (st === 'wait') && o.plan.includes('單一 LOGO 重描'), `${st} 送出一筆：${o && o.plan}`);
    await p.locator('#hand').screenshot({ path: `${out}/hand_${st}.png` }); await ctx.close();
  }
  await br.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
