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
    await p.click('[data-view=proof]'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}_7.png` });
    await p.click('#get'); [dl] = await Promise.all([p.waitForEvent('download'), p.click('#useKey')]); await dl.saveAs(`${out}/${name}_flyer.zip`); ok(uses === 2, name + ' 換一張圖再扣 1 張'); await p.waitForFunction(() => !document.querySelector('#useKey').disabled); await p.click('#pay .x');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' 工作區沒有左右捲動');
    await p.click('#a-send'); await p.waitForFunction(() => document.querySelector('#a-msg').textContent); ok((await p.textContent('#a-msg')).includes('信箱'), name + ' 沒填信箱會說');
    await p.screenshot({ path: `${out}/${name}_full.png`, fullPage: true }); ok(!errs.length, name + ' 沒有程式錯誤 ' + errs.slice(0, 3).join(' | ')); await ctx.close();
  }
  await br.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
