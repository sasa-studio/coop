// 下載版網頁檔：加照片＋祕密 → 產生連結 → 下載 .html → 斷網用 file:// 打開，卡片、相簿、貼紙、祕密都要能用。
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node card/tests/download_playtest.cjs [照片1 照片2 ...]
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const os = require('os');
const BASE = process.env.BASE || 'http://localhost:8765/card/';
(async () => {
  const { makeCode } = await import('./code.mjs'); const lib = await import('../lib.js');
  const pics = process.argv.slice(2);
  const b = await chromium.launch(); let fail = 0;
  const check = (ok, name) => { if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', name); };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE); await p.waitForTimeout(500);
  await p.fill('#f-to', '小安'); await p.fill('#f-m', '第一行\n第二行'); await p.fill('#f-f', '阿哲');
  await p.click('.stk-btn[data-st="sasa_love"], [data-st="sasa_love"]').catch(() => {});
  if (pics.length) {
    await p.click('#x-photos summary');
    await p.setInputFiles('#ph-file', pics); await p.waitForTimeout(1500);
    check((await p.$$('#ph-grid img')).length === pics.length, `選 ${pics.length} 張照片出現縮圖`);
    check(await p.isVisible('#send-paid'), '免費版型加照片要解鎖');
  }
  await p.click('#x-secret summary'); await p.fill('#f-sx', '祕密在檔案裡也打得開'); await p.fill('#f-pw', 'abcd1234');
  const code = makeCode();
  await p.fill('#code', code); await p.click('#code-go'); await p.waitForTimeout(300);
  await p.click('#make-link'); await p.waitForTimeout(1500);
  check(await p.isVisible('#dl'), '產生連結後有下載按鈕');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dl')]);
  const file = path.join(os.tmpdir(), 'card_dl_test.html'); await dl.saveAs(file);
  const html = fs.readFileSync(file, 'utf8');
  check(/給小安的卡片\.html/.test(await p.textContent('#dl-msg')), `檔名 ${await p.textContent('#dl-msg')}`);
  check(!/src="view\.js|href="view\.css/.test(html) && html.includes('__SASA_CARD'), `單一檔案（${Math.round(html.length / 1024)} KB）`);
  check(!html.includes('祕密在檔案裡'), '檔案裡沒有祕密明文');
  // 2026-12-22：下載檔和連結都不帶通行碼
  const packed = lib.decode(JSON.parse(html.match(/window\.__SASA_CARD = (\{.*?\});\n/s)[1]).d);
  check(!html.includes(code) && !('k' in packed) && lib.stampOk(packed), '下載檔裡沒有賀卡碼，只有互動版標記');
  // 斷網打開：只放行字型
  const off = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const blocked = [];
  await off.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); blocked.push(u); return r.abort(); });
  const v = await off.newPage(); const verrs = []; v.on('pageerror', (e) => verrs.push(e.message));
  await v.goto('file://' + file); await v.waitForTimeout(700);
  await v.click('.seal'); await v.waitForTimeout(3500);
  check(/第二行/.test(await v.textContent('#s-msg')), '斷網打開檔案，信紙正常');
  if (pics.length) check((await v.$$('#album .polaroid')).length === pics.length, `相簿 ${pics.length} 張`);
  if (pics.length) { await v.click('#album .polaroid'); await v.waitForTimeout(600); check(await v.isVisible('.zoom img'), '點照片放大'); await v.click('.zoom'); await v.waitForTimeout(500); }
  await v.fill('#sec-pw', 'abcd1234'); await v.click('#sec-go'); await v.waitForTimeout(2500);
  check(/檔案裡也打得開/.test(await v.textContent('#sec-text')), '檔案裡的祕密打得開');
  check(await v.getAttribute('#make', 'href') === 'https://sasa-games.web.app/card/', '「我也要寫一張」連回網站');
  check(await v.isHidden('#ribbon'), '已解鎖不顯示預覽版');
  check(!verrs.length, `沒有錯誤 ${verrs.join('|')}`);
  check(!blocked.some((u) => !/fonts\.(googleapis|gstatic)\.com/.test(u)), `除了字型沒有其他連線 ${blocked.filter((u) => !/fonts\./.test(u)).join(' ')}`);
  if (process.env.SHOT) await v.screenshot({ path: process.env.SHOT, fullPage: true });
  check(!errs.length, `製作頁沒有錯誤 ${errs.join('|')}`);
  await b.close(); console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();
