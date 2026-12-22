// 小檢定首頁（/mini/）的檢查：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/index_test.cjs [輸出資料夾]
// 雲端用 fake_cloud.cjs 的假伺服器。檢查：
//   1 第一次來：搜尋與預覽標籤齊全、拔河卡片是本週題目、整週沒人玩時排行榜說清楚、沒有錯誤
//   2 玩過的人：卡片上有自己的最高紀錄；排行榜列前 8 名＋自己的縣市，可以展開成 22 縣市；#rally 進來直接全開
//   3 換週：下週一題目自動換；topics.json 排到哪一週（快用完會提醒）
//   4 連不上雲端、讀不到題目：頁面照樣能用
//   5 每一件上線的作品都在首頁和 sitemap 裡，卡片連得到
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { fakeCloud } = require('./fake_cloud.cjs');
const ROOT = path.resolve(__dirname, '..', '..');
const PAGE = 'http://localhost:8765/mini/';
const out = process.argv[2] || '/tmp/mini_index_shots';
fs.mkdirSync(out, { recursive: true });

const fails = [];
const ok = (cond, what) => { if (!cond) { fails.push(what); console.log('  ✗', what); } return cond; };
const topics = JSON.parse(fs.readFileSync(path.join(ROOT, 'mini', 'tug', 'topics.json'), 'utf8'));
// 跟 mini/rally.js 的 weekKey 同一個算法
function weekKey(ms) {
  const d = new Date(ms + 8 * 3600e3);
  const day = (d.getUTCDay() + 6) % 7;
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  const y = mon.getUTCFullYear();
  return `${y}w${String(Math.floor((mon - Date.UTC(y, 0, 1)) / 864e5 / 7) + 1).padStart(2, '0')}`;
}

(async () => {
  const browser = await chromium.launch();
  async function open({ url = PAGE, vp = { width: 390, height: 844 }, cloud = fakeCloud(), init, at, quiet = false, noTopics = false } = {}) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true });
    await cloud.attach(ctx);
    if (noTopics) await ctx.route('**/mini/tug/topics.json', (r) => r.abort());
    if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage();
    if (at) await p.clock.setFixedTime(new Date(at));
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error' && !(quiet && /Failed to load resource|ERR_FAILED/.test(m.text()))) errs.push(m.text()); });
    await p.goto(url);
    await p.waitForFunction(() => !/讀取中/.test(document.getElementById('board').textContent), null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(400);
    return { ctx, p, errs, cloud };
  }
  const state = (p) => p.evaluate(() => ({
    topic: document.getElementById('tug-topic').textContent,
    rows: [...document.querySelectorAll('#board li')].map((li) => li.textContent),
    me: (document.querySelector('#board li.me') || {}).textContent || null,
    more: !document.getElementById('board-more').hidden,
    recs: [...document.querySelectorAll('.rec.on')].map((e) => e.textContent),
    sx: document.documentElement.scrollWidth > innerWidth + 1,
  }));

  console.log('1 第一次來');
  {
    const html = fs.readFileSync(path.join(ROOT, 'mini', 'index.html'), 'utf8');
    for (const tag of ['<link rel="canonical" href="https://sasa-games.web.app/mini/">', '<meta property="og:url" content="https://sasa-games.web.app/mini/">',
      '<meta name="twitter:card" content="summary_large_image">', 'property="og:description"', 'property="og:image:width" content="1200"']) ok(html.includes(tag), `首頁有 ${tag}`);
    const img = (html.match(/property="og:image" content="https:\/\/sasa-games\.web\.app\/([^"]+)"/) || [])[1];
    ok(img && fs.existsSync(path.join(ROOT, img)), `預覽圖檔案在：${img}`);
    const { ctx, p, errs } = await open();
    const s = await state(p);
    const want = (topics[weekKey(Date.now())] || topics.default).title;
    ok(s.topic === `本週題目：${want}。`, `拔河卡片是本週題目：${s.topic}`);
    ok(s.rows.length === 1 && /還沒有人加分/.test(s.rows[0]) && !s.more, `整週沒人玩時排行榜說清楚：${s.rows[0]}`);
    ok(!s.recs.length, '沒玩過就不顯示紀錄');
    ok(!s.sx, '沒有橫向捲動');
    ok(!errs.length, `沒有錯誤：${errs}`);
    await p.screenshot({ path: `${out}/1_first.png`, fullPage: true });
    await ctx.close();
  }

  console.log('2 玩過的人');
  {
    const wk = weekKey(Date.now());
    const rally = { [wk]: { tpe: 120, ntpc: 96, khh: 88, txg: 61, tnn: 55, tyn: 40, hsz: 33, cha: 21, ila: 12, pif: 9, hua: 3 } };
    const init = () => {
      localStorage.setItem('sasa-mini-county', 'hua');
      localStorage.setItem('sasa-mini-best-laundry', JSON.stringify({ s: 83, n: 2 }));
      localStorage.setItem('sasa-mini-best-raincoat', JSON.stringify({ s: 28, n: 1 }));
    };
    const { ctx, p, errs } = await open({ cloud: fakeCloud({ rally }), init });
    await p.waitForFunction(() => document.querySelectorAll('.rec.on').length === 2, null, { timeout: 5000 }).catch(() => {});
    let s = await state(p);
    ok(s.recs.length === 2 && /^你的紀錄：甲「.+」83%$/.test(s.recs[0]) && /^你的紀錄：丁「.+」28%$/.test(s.recs[1]), `卡片上有自己的紀錄：${s.recs.join('｜')}`);
    ok(s.rows.length === 9 && s.rows[0].startsWith('1臺北市') && s.me && s.me.startsWith('11花蓮縣'), `前 8 名＋自己的縣市（第 11 名）：${s.rows.length} 列，${s.me}`);
    ok(s.more, '有「看全部 22 縣市」');
    await p.screenshot({ path: `${out}/2_played.png`, fullPage: true });
    await p.click('#board-more');
    s = await state(p);
    ok(s.rows.length === 22 && !s.more, `展開後 22 縣市都在：${s.rows.length}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
    const o = await open({ url: `${PAGE}#rally`, cloud: fakeCloud({ rally }), init });
    s = await state(o.p);
    ok(s.rows.length === 22 && !s.more, `從結果頁點「看全台排行」進來直接全開：${s.rows.length}`);
    await o.ctx.close();
    // 桌機寬度
    const d = await open({ vp: { width: 1280, height: 800 }, cloud: fakeCloud({ rally }), init });
    ok(!(await state(d.p)).sx, '桌機沒有橫向捲動');
    await d.p.screenshot({ path: `${out}/2_desktop.png`, fullPage: true });
    await d.ctx.close();
    const n = await open({ vp: { width: 320, height: 568 }, cloud: fakeCloud({ rally }), init });
    ok(!(await state(n.p)).sx, '320 寬沒有橫向捲動');
    await n.ctx.close();
  }

  console.log('3 換週');
  {
    // 下週一凌晨（台北）
    const now = new Date(Date.now() + 8 * 3600e3);
    const nextMon = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (7 - (now.getUTCDay() + 6) % 7)) - 8 * 3600e3 + 3600e3;
    const wk = weekKey(nextMon);
    const want = (topics[wk] || topics.default).title;
    const { ctx, p, errs } = await open({ at: nextMon });
    const s = await state(p);
    ok(s.topic === `本週題目：${want}。`, `下週一（${wk}）題目自動換成：${s.topic}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
    // 題目排到哪一週
    const weeks = Object.keys(topics).filter((k) => /^\d{4}w\d{2}$/.test(k)).sort();
    let left = 0;
    for (let t = Date.now(); weeks.includes(weekKey(t)) || weekKey(t) === weekKey(Date.now()); t += 7 * 864e5) { left++; if (left > 60) break; }
    console.log(`  題目排到 ${weeks[weeks.length - 1]}，從本週算起還有 ${left} 週有題目` + (left <= 2 ? '（快用完了，該補 topics.json）' : ''));
  }

  console.log('4 連不上雲端、讀不到題目');
  {
    const cloud = fakeCloud(); cloud.down = true;
    const { ctx, p, errs } = await open({ cloud, quiet: true, noTopics: true });
    const s = await state(p);
    ok(s.topic === '每週一題。', `讀不到題目就留著不會過期的那句：${s.topic}`);
    ok(s.rows.length === 1 && /連不上/.test(s.rows[0]), `排行榜老實說連不上：${s.rows[0]}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  console.log('5 上線的作品都在首頁和 sitemap');
  {
    const html = fs.readFileSync(path.join(ROOT, 'mini', 'index.html'), 'utf8');
    const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    const live = fs.readdirSync(path.join(ROOT, 'mini'), { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, 'mini', d.name, 'index.html')) && fs.existsSync(path.join(ROOT, 'mini', d.name, 'og.png')))
      .map((d) => d.name);
    ok(live.length >= 3, `找到上線的作品：${live.join('、')}`);
    for (const id of live) {
      ok(html.includes(`href="${id}/"`), `首頁有 ${id} 的卡片`);
      ok(new RegExp(`const LIVE = \\[[^\\]]*'${id}/'`).test(html), `「隨便抽一個」抽得到 ${id}`);
      ok(sitemap.includes(`<loc>https://sasa-games.web.app/mini/${id}/</loc>`), `sitemap 有 /mini/${id}/`);
      const page = fs.readFileSync(path.join(ROOT, 'mini', id, 'index.html'), 'utf8');
      ok(page.includes(`<link rel="canonical" href="https://sasa-games.web.app/mini/${id}/">`), `${id} 有 canonical`);
      ok(page.includes(`property="og:url" content="https://sasa-games.web.app/mini/${id}/"`), `${id} 有 og:url`);
      ok(page.includes('name="twitter:card"'), `${id} 有 twitter:card`);
    }
  }

  await browser.close();
  console.log(fails.length ? `\n有 ${fails.length} 項沒過：\n- ${fails.join('\n- ')}` : '\n全部通過');
  if (fails.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
