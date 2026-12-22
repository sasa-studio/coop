// 看卡頁自動試玩：每個版型都從頭玩到信紙出現。
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node card/tests/view_playtest.cjs [截圖資料夾]
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/card/';
const OUT = process.argv[2] || '';
const enc = (d) => Buffer.from(JSON.stringify({ v: 1, ...d })).toString('base64url');
const LONG = '第一頁：我們認識三年了。\n\n第二頁：謝謝你總是在。\n\n第三頁：明年也一起去看海吧。';
const msg = '這一年辛苦了。\n謝謝你每次在我想放棄的時候，都說「再撐一下下就好」。\n\n明年也請多指教！';
const CASES = [
  { t: 'letter', o: 'bday' }, { t: 'fold', o: 'thanks' }, { t: 'candle', o: 'bday', n: 5, k: 'PAID' },
  { t: 'scratch', o: 'love', k: 'PAID' }, { t: 'stars', o: 'love', k: 'PAID' }, { t: 'stars', o: 'xmas', k: 'PAID' },
  { t: 'capsule', o: 'newyear', at: '2020-01-01T00:00', k: 'PAID' }, { t: 'capsule', o: 'newyear', at: '2099-01-01T00:00' },
  { t: 'story', o: 'love', m: LONG, k: 'PAID', fx: 'heart', st: 'sasa_love' }, { t: 'ticket', o: 'cheer', m: LONG, k: 'PAID', fx: 'star' },
  { t: 'delivery', o: 'bday', k: 'PAID', fx: 'confetti', st: 'f_hulu', ch: '我：明天要不要去看海\n小安：好啊！\n我：那七點見', qq: '我們第一次見面在哪？', qa: ['圖書館', '夜市', '公車上'] },
  { t: 'letter', o: 'xmas', fx: 'snow', st: 'sasa_hi' },
  { t: 'bouquet', o: 'valentine', m: LONG, k: 'PAID', fx: 'petal', st: 'sasa_love' }, { t: 'stars', o: 'valentine', k: 'PAID' },
];
(async () => {
  const lib = await import('../lib.js'); const { makeCode } = await import('./code.mjs');
  const browser = await chromium.launch();
  let fail = 0;
  for (const vp of [{ name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true }, { name: 'desk', width: 1280, height: 800 }]) {
    for (const cs of CASES) {
      const d = { to: '小安', ti: '', m: msg, f: '阿哲', ...cs }; if (d.k === 'PAID') { delete d.k; d.p = lib.stamp(d); }
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
      const page = await ctx.newPage(); const errs = [];
      page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/fonts/.test(m.text()) && errs.push(m.text()));
      await page.goto(BASE + 'view.html#d=' + enc(d)); await page.waitForTimeout(700);
      const tag = `${vp.name}_${cs.t}_${cs.o}${cs.at && cs.at > '2050' ? '_locked' : ''}${cs.fx ? '_' + cs.fx : ''}`;
      if (OUT) await page.screenshot({ path: `${OUT}/${tag}_0.png` });
      const box = async (sel) => (await page.locator(sel).first().boundingBox());
      try {
        if (cs.t === 'letter') await page.click('.seal');
        if (cs.t === 'fold') await page.click('.fold');
        if (cs.t === 'candle') { for (const f of await page.$$('.flame')) { await f.click({ force: true }); await page.waitForTimeout(120); } }
        if (cs.t === 'scratch') {
          const b = await box('.scratch-wrap canvas');
          await page.mouse.move(b.x + 10, b.y + 10); await page.mouse.down();
          for (let y = 10; y < b.height; y += 30) { await page.mouse.move(b.x + 8, b.y + y, { steps: 2 }); await page.mouse.move(b.x + b.width - 8, b.y + y, { steps: 6 }); }
          await page.mouse.up();
        }
        if (cs.t === 'stars') {
          const { width: W, height: H } = vp; const s = Math.min(W, H) * 0.33;
          const sp = shapePoints(cs.o);
          for (const [x, y] of sp) { await page.mouse.click(W / 2 + x * s, H * 0.5 + y * s); await page.waitForTimeout(80); }
        }
        if (cs.t === 'story') { for (let i = 0; i < 5; i++) { await page.mouse.click(vp.width * 0.85, vp.height / 2); await page.waitForTimeout(250); } }
        if (cs.t === 'ticket') { await page.click('.tk-stub'); await page.waitForTimeout(1500); for (let i = 0; i < 3; i++) { await page.click('.tracks'); await page.waitForTimeout(300); } }
        if (cs.t === 'delivery') {
          if (!(await page.isDisabled('.deck-nav .primary'))) throw new Error('蠟燭還沒吹就能下一張');
          await page.click('.dcard.on .one-candle'); await page.waitForTimeout(300); await page.click('.deck-nav .primary');
          await page.waitForSelector('.dcard.on .bub:nth-child(3):not(.typing)', { timeout: 8000 }); await page.waitForTimeout(400); await page.click('.deck-nav .primary');
          const opts = await page.$$('.dcard.on .qo'); for (const b of opts) if ((await b.textContent()) !== '圖書館') { await b.click(); break; }
          if (!(await page.isDisabled('.deck-nav .primary'))) throw new Error('答錯也能下一張');
          await page.click('.dcard.on .qo >> text=圖書館'); await page.waitForTimeout(300); await page.click('.deck-nav .primary'); await page.waitForTimeout(1500); await page.click('.deck-nav .primary');
        }
        if (cs.t === 'bouquet') {
          const fl = await page.$$('.flower'); if (fl.length !== 3) throw new Error('花數不對 ' + fl.length);
          await fl[0].click({ force: true }); await page.waitForTimeout(600);
          if (!/第一頁/.test(await page.textContent('.bq-note'))) throw new Error('花沒說話');
          for (const f of fl.slice(1)) { await f.click({ force: true }); await page.waitForTimeout(300); }
        }
        if (cs.t === 'capsule') {
          if (cs.at > '2050') { const t = await page.textContent('.cap-text'); if (!/2099/.test(t) || !/天/.test(t)) throw new Error('鎖住的膠囊沒顯示倒數：' + t); }
          else for (let i = 0; i < 3; i++) { await page.click('.capsule', { force: true }); await page.waitForTimeout(250); }
        }
        if (OUT) { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${tag}_1.png` }); }
        if (!(cs.at > '2050')) {
          await page.waitForSelector('#after:not([hidden])', { timeout: 9000 });
          await page.waitForTimeout(800);
          const multi = cs.t === 'story' || cs.t === 'ticket' || cs.t === 'bouquet';
          const txt = await page.textContent(multi ? '.endpage' : '#sheet');
          if (!txt.includes('阿哲') || (!multi && !cs.m && !txt.includes('再撐一下下就好'))) throw new Error('結尾內容不對：' + txt.slice(0, 60));
          if (cs.st && !(await page.isVisible('img.sticker'))) throw new Error('貼紙沒出現');
          if (cs.fx && !(await page.$('#bgfx'))) throw new Error('背景動態沒出現');
          const rib = await page.isVisible('#ribbon'); if (rib) throw new Error('付過錢還出現預覽版');
          if (OUT) await page.screenshot({ path: `${OUT}/${tag}_2.png`, fullPage: true });
        }
        if (errs.length) throw new Error(errs.join(' | '));
        console.log('ok  ', tag);
      } catch (e) { fail++; console.log('FAIL', tag, e.message); if (OUT) await page.screenshot({ path: `${OUT}/${tag}_fail.png` }); }
      await ctx.close();
    }
  }
  // 付費版型沒碼 → 預覽版
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(BASE + 'view.html#d=' + enc({ t: 'stars', o: 'love', m: 'x' })); await page.waitForTimeout(300);
  if (!(await page.isVisible('#ribbon'))) { fail++; console.log('FAIL 沒碼的付費版型沒有預覽版標示'); } else console.log('ok   沒碼＝預覽版');
  // 2026-12-22：新連結帶互動版標記、不帶通行碼；內容被改過標記就失效；舊連結（碼在 k）照樣認
  const calls = []; await page.route('https://api.gumroad.com/**', (r) => { calls.push(new URLSearchParams(r.request().postData() || '').get('license_key')); return r.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false}' }); });
  const paid = { t: 'stars', o: 'love', to: '小安', m: '原本的內容' };
  const tell = (ok, name) => { if (!ok) { fail++; console.log('FAIL', name); } else console.log('ok  ', name); };
  await page.goto(BASE + 'view.html#d=' + enc({ ...paid, p: lib.stamp(paid) })); await page.reload(); await page.waitForTimeout(400);
  tell(await page.isHidden('#ribbon') && calls.length === 0, '帶標記的連結是正式版，而且不用連收款平台');
  await page.goto(BASE + 'view.html#d=' + enc({ ...paid, m: '被改過的內容', p: lib.stamp(paid) })); await page.reload(); await page.waitForTimeout(400);
  tell(await page.isVisible('#ribbon'), '內容被改過，標記失效＝預覽版');
  await page.goto(BASE + 'view.html#d=' + enc({ ...paid, k: makeCode() })); await page.reload(); await page.waitForTimeout(400);
  tell(await page.isHidden('#ribbon'), '舊連結（賀卡碼在 k）照樣是正式版');
  await page.goto(BASE + 'view.html#d=' + enc({ ...paid, k: '00000000-00000000-00000000-00000000' })); await page.reload(); await page.waitForTimeout(600);
  tell(await page.isVisible('#ribbon') && calls.length === 1, '舊連結帶假的 Gumroad 碼：上網確認後變預覽版');
  await page.unroute('https://api.gumroad.com/**');
  // 壞連結
  await page.goto(BASE + 'view.html#d=%%%'); await page.reload(); await page.waitForTimeout(300);
  if (!/不完整/.test(await page.textContent('body'))) { fail++; console.log('FAIL 壞連結沒提示'); } else console.log('ok   壞連結有提示');
  // XSS：內容裡的標籤只能是文字
  await page.goto(BASE + 'view.html#d=' + enc({ t: 'letter', o: 'any', to: '<img src=x onerror=alert(1)>', m: '<script>alert(1)</script>', f: '<b>x</b>' })); await page.reload(); await page.waitForTimeout(300);
  if (await page.$('#stage img, #sheet img, #sheet b, #sheet script')) { fail++; console.log('FAIL 使用者內容被當成 HTML'); } else console.log('ok   使用者內容只當文字');
  await browser.close();
  console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();
function shapePoints(occId) {
  if (occId === 'bday' || occId === 'cheer' || occId === 'newyear') return Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1; return [Math.cos(a) * r, Math.sin(a) * r + 0.08]; });
  if (occId === 'xmas') return [[0, -1], [0.45, -0.35], [0.25, -0.35], [0.7, 0.3], [0.15, 0.3], [0.15, 0.62], [-0.15, 0.62], [-0.15, 0.3], [-0.7, 0.3], [-0.25, -0.35], [-0.45, -0.35]];
  return Array.from({ length: 12 }, (_, i) => { const t = (i / 12) * Math.PI * 2; return [16 * Math.sin(t) ** 3 / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.05]; });
}
