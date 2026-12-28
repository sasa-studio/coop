// 中英切換自動檢查（老闆 2026-12-22：中文模式不要冒出英文、要能切英文）
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node js/tests/i18n_playtest.cjs [截圖資料夾]
// 新頁面接上 js/i18n.js 後，把網址加進 PAGES。
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = process.argv[2] || '';
const PAGES = ['bday/', 'bday/view.html', 'stream/', 'store/'];
// 中文模式允許出現的英文：品牌、軟體名、金額、網址
const ZH_OK = /^(X+|AI|LOGO|CMYK|LINE|STORE|NT|OBS|Streamlabs|Steam|Q|sasastudio|tw|gmail|com|sasa|games|web|app|bday)$/;

function visibleText() {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentElement; const s = n.nodeValue.trim();
    if (!s || !p || p.closest('script,style,svg,[hidden],[data-no-i18n]')) continue;
    const r = p.getBoundingClientRect(); const cs = getComputedStyle(p);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (r.width === 0 && r.height === 0) continue;
    out.push(s);
  }
  document.querySelectorAll('[alt],[placeholder],[aria-label]').forEach((e) => ['alt', 'placeholder', 'aria-label'].forEach((a) => { const v = e.getAttribute(a); if (v && !e.closest('svg,[data-no-i18n]')) out.push(v); }));
  out.push(document.title);
  return out;
}
const CJK = /[\u3400-\u9fff\uff01-\uff5e\u3001-\u3011]/;

(async () => {
  const browser = await chromium.launch();
  let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } else console.log('✓', m); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route('https://api.gumroad.com/**', (r) => r.fulfill({ json: { success: true, uses: 0, purchase: { quantity: 1 } } }));
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));

  for (const u of PAGES) {
    // 英文模式：一個中文字都不能有
    await page.goto(BASE + u + (u.includes('?') ? '&' : '?') + 'lang=en&mute'); await page.waitForTimeout(900);
    const en = (await page.evaluate(visibleText)).filter((s) => CJK.test(s));
    ok(en.length === 0, `${u} 英文模式沒有中文` + (en.length ? '：' + en.slice(0, 6).join(' | ') : ''));
    if (OUT) await page.screenshot({ path: `${OUT}/${u.replace(/\W/g, '_')}_en.png`, fullPage: !u.includes('view') });
    // 中文模式：除了品牌名，不出現英文單字
    await page.goto(BASE + u + (u.includes('?') ? '&' : '?') + 'lang=zh&mute'); await page.waitForTimeout(900);
    const words = (await page.evaluate(visibleText)).join(' ').match(/[A-Za-z]{2,}|\bQ\b/g) || [];
    const bad = [...new Set(words.filter((x) => !ZH_OK.test(x)))];
    ok(bad.length === 0, `${u} 中文模式沒有多餘英文` + (bad.length ? '：' + bad.join(', ') : ''));
    if (OUT) await page.screenshot({ path: `${OUT}/${u.replace(/\W/g, '_')}_zh.png`, fullPage: !u.includes('view') });
  }

  // 播報頁英文模式一路播完（範例內容），每一幕都不能有中文
  await page.goto(BASE + 'bday/view.html?lang=en&mute'); 
  let leak = [];
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(450);
    if (await page.locator('#tap').count()) { for (let k = 0; k < 3; k++) { await page.click('#tap'); await page.waitForTimeout(150); } }
    for (const c of await page.$$('.cloud:not(.gone)')) { await c.click({ force: true }); await page.waitForTimeout(80); }
    if (await page.locator('#st:not(.lit)').count()) await page.click('#st');
    if (await page.locator('#cake:not(.out)').count()) await page.click('#cake');
    await page.waitForTimeout(1500);
    leak = leak.concat((await page.evaluate(visibleText)).filter((s) => CJK.test(s)));
    if (OUT) await page.screenshot({ path: `${OUT}/view_en_${i}.png` });
    if (await page.locator('.end-card img').count()) break;
    if (await page.locator('#next:not([hidden])').count()) await page.click('#next');
  }
  ok(await page.locator('.end-card img').count() === 1, '英文播報頁播到紀念卡');
  ok(leak.length === 0, '英文播報頁每一幕都沒有中文' + (leak.length ? '：' + [...new Set(leak)].slice(0, 6).join(' | ') : ''));
  if (OUT) { const src = await page.getAttribute('.end-card img', 'src'); require('fs').writeFileSync(`${OUT}/card_en.png`, Buffer.from(src.split(',')[1], 'base64')); }

  // 切換鈕：按了會記住，換頁也維持
  await page.goto(BASE + 'stream/?lang=zh'); await page.goto(BASE + 'stream/'); await page.waitForTimeout(500);
  ok(await page.locator('header .sasa-lang').count() === 1, '實況頁右上有切換鈕');
  await Promise.all([page.waitForNavigation(), page.click('.sasa-lang')]); await page.waitForTimeout(500);
  ok((await page.textContent('h1')).includes('sand bath'), '按 EN 後變英文');
  await page.goto(BASE + 'store/'); await page.waitForTimeout(500);
  ok((await page.textContent('.how h2')) === 'How to buy', '換到產品總站也是英文（有記住）');
  ok((await page.textContent('#count')).includes('items'), '產品總站件數是英文');
  // 英文製作頁產生的連結帶 lang=en；播放頁內嵌試看框不放切換鈕
  await page.goto(BASE + 'bday/'); await page.waitForTimeout(600);
  await page.fill('input[name=n]', 'Amy'); await page.fill('#key', 'A1B2C3D4-11111111-22222222-33333333'); await page.dispatchEvent('#key', 'change');
  await page.waitForTimeout(300); await page.click('#make-link'); await page.waitForSelector('#result:not([hidden])');
  ok((await page.inputValue('#link')).includes('lang=en'), '英文製作頁的連結帶 lang=en');
  ok(await page.frameLocator('.hero iframe').locator('.sasa-lang').count() === 0, '內嵌試看框不顯示切換鈕');
  await Promise.all([page.waitForNavigation(), page.click('.sasa-lang')]); await page.waitForTimeout(500);
  ok((await page.textContent('h1')).includes('全台灣'), '再按一次切回中文');
  ok(errs.length === 0, '沒有頁面錯誤' + (errs.length ? '：' + errs.join(' | ') : ''));
  await browser.close();
  console.log(fail ? `\n${fail} 項失敗` : '\n全部通過'); process.exit(fail ? 1 : 0);
})();
