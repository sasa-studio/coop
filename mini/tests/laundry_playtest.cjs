// 收衣服檢定自動試玩：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/laundry_playtest.cjs [快手|慢手|亂點] [輸出資料夾]
//   ONLY=2,3 node mini/tests/laundry_playtest.cjs   只跑其中幾段
// 雲端（匿名登入、遊玩計數、縣市大賽）用 fake_cloud.cjs 的假伺服器，不碰真資料。
// 七段：
//   1 真的點完三個下午：結果卡、分享列、計數、縣市大賽
//   2 五個等第的結果頁：分享文字與網址、存圖、複製、再收一次、個人紀錄
//   3 朋友戰帖：從分享連結進來的開場與輸贏那一行；網址被亂改也不會壞
//   4 分享頁：五個等第的靜態頁與預覽圖都在，人點進來會被帶回遊戲
//   5 舊版頁面（主機快取一小時內回訪的人）配新程式也能用
//   6 各種手機尺寸：開場的開始鍵、結果頁的分享鍵都按得到，沒有橫向捲動
//   7 雲端連不上：照樣能玩到結果，只是不加分
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { fakeCloud } = require('./fake_cloud.cjs');
const mode = process.argv[2] || '快手';
const out = process.argv[3] || '/tmp/laundry_shots';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
const want = (n) => !ONLY.length || ONLY.includes(n);
const PAGE = 'http://localhost:8765/mini/laundry/';
const ROOT = path.resolve(__dirname, '..', '..');
fs.mkdirSync(out, { recursive: true });

const fails = [];
const ok = (cond, what) => { if (!cond) { fails.push(what); console.log('  ✗', what); } return cond; };
// 三個下午的假成績，湊出指定的平均分數
const fake = (a, b, c, extra = {}) => [a, b, c].map((score, i) => ({
  score, dry: Math.round(score / 10), total: [9, 13, 11][i], beatRain: score >= 95, time: score >= 95 ? 6 : 9, ...extra,
}));
const SETS = { s: fake(100, 97, 91), a: fake(96, 81, 72), b: fake(100, 70, 55, { tookAloha: true, uniWet: true }), c: fake(70, 44, 30), d: fake(40, 22, 12) };

async function open(browser, { url = PAGE, vp = { width: 390, height: 780 }, cloud = fakeCloud(), quiet = false } = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await cloud.attach(ctx);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !(quiet && /Failed to load resource|ERR_FAILED/.test(m.text()))) errs.push(m.text()); });
  await p.goto(url);
  await p.waitForFunction(() => window.__laundry && window.__laundry.showResult);
  await p.waitForTimeout(300);
  return { ctx, p, errs, cloud };
}
const result = (p, R) => p.evaluate((R) => { const G = window.__laundry; G.results = R; G.showResult(); }, R);
const shareInfo = (p) => p.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const dec = (a) => (a ? decodeURIComponent(a.href.split('text=')[1] || '') : '');
  return {
    line: dec(q('#share .shr-line')), threads: dec(q('#share .shr-threads')), lineHref: q('#share .shr-line') ? q('#share .shr-line').href : '',
    verdict: q('#res-line') ? q('#res-line').textContent : null, img: q('#res-img').src.length,
    oldBtns: !!(q('#btn-share') || q('#btn-save')), next: document.querySelectorAll('#next a').length,
  };
});
// 元素有沒有完整落在它的捲動容器看得到的範圍裡（先捲到它）
const reachable = (p, sel) => p.evaluate((sel) => {
  const el = document.querySelector(sel); if (!el) return false;
  el.scrollIntoView({ block: 'nearest' });
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
}, sel);

(async () => {
  // 語系設成 UTF-8：容器預設語系不是 UTF-8 時，瀏覽器會把中文下載檔名換成 download，存圖那一項就驗不到
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });

  // ───── 1 真的點完三個下午 ─────
  if (want(1)) {
    console.log(`1 真的點完三個下午（${mode}）`);
    const { ctx, p, errs, cloud } = await open(browser);
    await p.screenshot({ path: `${out}/0_title.png` });
    await p.click('#btn-start');
    for (let r = 0; r < 3; r++) {
      await p.waitForSelector('#scr-round:not([hidden])');
      if (r === 0) await p.screenshot({ path: `${out}/1_intro.png` });
      await p.click('#btn-go');
      const delay = mode === '快手' ? 260 : mode === '慢手' ? 900 : 150;
      let shot = false;
      for (let k = 0; k < 120; k++) {
        const st = await p.evaluate(() => {
          const G = window.__laundry;
          const s = Math.min(innerWidth / 400, innerHeight / 720), ox = (innerWidth - 400 * s) / 2, oy = (innerHeight - 720 * s) / 2;
          const hang = G.items.filter((it) => it.state === 'hang' && !it.neighbor);
          const it = hang[0];
          return { scene: G.scene, t: G.t, target: it ? { x: ox + it.x * s, y: oy + (it.y + it.h * 0.55) * s } : null };
        });
        if (st.scene !== 'play') break;
        if (!shot && st.t > 3) { await p.screenshot({ path: `${out}/${r + 1}_play.png` }); shot = true; }
        if (st.target) {
          let { x, y } = st.target;
          if (mode === '亂點') { x += (Math.random() - 0.5) * 120; y += (Math.random() - 0.5) * 120; }
          await p.mouse.click(x, y);
        }
        await p.waitForTimeout(delay);
      }
    }
    await p.waitForSelector('#scr-result:not([hidden])', { timeout: 15000 });
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/9_result.png` });
    const res = await p.evaluate(() => window.__laundry.results);
    const info = await shareInfo(p);
    const score = Math.round(res.reduce((a, r) => a + r.score, 0) / 3);
    console.log('  三回合', JSON.stringify(res.map((r) => r.score)), '平均', score);
    ok(res.length === 3, '三回合都有結果');
    ok(info.img > 10000, '結果卡有畫出來');
    ok(new RegExp(`https://sasa-games\\.web\\.app/mini/laundry/r/[sabcd]/\\?s=${score}$`).test(info.line), `LINE 分享帶等第分享頁網址：${info.line}`);
    ok(info.line.includes(`${score}%`) && info.threads === info.line, '分享文字帶分數，Threads 同一段');
    ok(info.next === 2, '結果頁有下一件和拔河的入口');
    // 縣市大賽：第一次要選縣市
    await p.selectOption('#rally-pick', 'tnn');
    await p.click('#rally-go');
    await p.waitForFunction(() => /臺南市加了/.test(document.getElementById('rally').textContent), null, { timeout: 5000 }).catch(() => {});
    const rallyText = await p.evaluate(() => document.getElementById('rally').textContent);
    ok(/你替臺南市加了 \d+ 分/.test(rallyText), `縣市大賽加分：${rallyText.slice(0, 40)}`);
    await p.waitForTimeout(300);
    const g = Object.keys(cloud.plays).filter((k) => /^laundryg[sabcd]$/.test(k));
    ok(cloud.plays.laundry === 1 && g.length === 1 && cloud.plays[g[0]] === 1, `計數：開始 1 次、等第 1 次（${JSON.stringify(cloud.plays)}）`);
    ok(Object.values(cloud.rally).some((w) => w.tnn >= 5), '縣市積分有寫進去');
    ok(!cloud.denied.length, `沒有被規則擋：${cloud.denied}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  // ───── 2 五個等第的結果頁 ─────
  if (want(2)) {
    console.log('2 五個等第的結果頁');
    const { ctx, p, errs, cloud } = await open(browser);
    const seen = [];
    for (const id of ['c', 'a', 's', 'b', 'd']) {
      await result(p, SETS[id]);
      await p.waitForTimeout(500);
      const info = await shareInfo(p);
      const score = Math.round(SETS[id].reduce((a, r) => a + r.score, 0) / 3);
      seen.push(`${id}:${score}`);
      ok(info.line.endsWith(`https://sasa-games.web.app/mini/laundry/r/${id}/?s=${score}`), `${id} 分享網址對：${info.line.slice(-52)}`);
      ok(info.lineHref.startsWith('https://line.me/R/share?text='), `${id} LINE 連結格式`);
      const src = await p.evaluate(() => document.getElementById('res-img').src);
      fs.writeFileSync(`${out}/card_${id}.png`, Buffer.from(src.split(',')[1], 'base64'));
      if (id === 'c') ok(info.verdict === '傳給朋友，看誰比較厲害。', `第一次玩的那一行：${info.verdict}`);
      if (id === 'a') ok(/個人新紀錄.*83%.*之前最高 48%/.test(info.verdict), `破紀錄那一行：${info.verdict}`);
      if (id === 'b') ok(/你的最高紀錄是 96%，這次 75%/.test(info.verdict), `沒破紀錄那一行：${info.verdict}`);
    }
    console.log('  等第:分數', seen.join(' '));
    // 複製連結
    await p.click('#share .shr-copy');
    await p.waitForTimeout(200);
    const msg = await p.evaluate(() => document.querySelector('#share .shr-msg').textContent);
    ok(/已複製/.test(msg), `複製連結有回應：${msg}`);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(/\/mini\/laundry\/r\/d\/\?s=25$/.test(clip), `剪貼簿內容：${clip.slice(-40)}`);
    // 存圖
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('#share .shr-pic')]);
    ok(dl && /收衣服檢定結果\.png$/.test(dl.suggestedFilename()), `存圖會下載：${dl && dl.suggestedFilename()}`);
    await p.waitForTimeout(400);
    ok(cloud.plays.laundryshare === 1, `分享只算一次（同一張結果按兩個鈕）：${cloud.plays.laundryshare}`);
    for (const sel of ['#share .shr-line', '#share .shr-threads', '#share .shr-pic', '#share .shr-copy', '#btn-again']) ok(await reachable(p, sel), `${sel} 捲得到、按得到`);
    // 再收一次
    await p.click('#btn-again');
    await p.waitForSelector('#scr-round:not([hidden])');
    const st = await p.evaluate(() => ({ n: window.__laundry.results.length, best: document.getElementById('best').textContent }));
    ok(st.n === 0, '再收一次會從第一個下午重來');
    ok(/甲上「陽台閃電俠」96%/.test(st.best), `開場記得最高紀錄：${st.best}`);
    await p.waitForTimeout(300);
    ok(cloud.plays.laundryagain === 1 && cloud.plays.laundry === 1, `再玩有計數：${JSON.stringify(cloud.plays)}`);
    ok(!cloud.denied.length, `沒有被規則擋：${cloud.denied}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  // ───── 3 朋友戰帖 ─────
  if (want(3)) {
    console.log('3 朋友戰帖');
    const { ctx, p, errs, cloud } = await open(browser, { url: PAGE + '?from=a&s=82' });
    const dare = await p.evaluate(() => { const d = document.getElementById('dare'); return { hidden: d.hidden, text: d.textContent }; });
    ok(!dare.hidden && /朋友拿到甲「看天收衣達人」衣服乾燥率 82%。換你收收看。/.test(dare.text), `開場有朋友的成績：${dare.text}`);
    await p.screenshot({ path: `${out}/dare_title.png` });
    ok(await reachable(p, '#btn-start'), '有戰帖時開始鍵還是按得到');
    await result(p, SETS.s); await p.waitForTimeout(300);
    let v = (await shareInfo(p)).verdict;
    ok(v === '你 96%，朋友 82%。你贏了，傳回去給他看。', `贏的那一行：${v}`);
    await result(p, SETS.b); await p.waitForTimeout(300);
    v = (await shareInfo(p)).verdict;
    ok(v === '你 75%，朋友 82%，還差 7%。再收一次，討回來。', `輸的那一行：${v}`);
    await result(p, fake(90, 82, 74)); await p.waitForTimeout(300);
    v = (await shareInfo(p)).verdict;
    ok(v === '你跟朋友一樣是 82%。再收一次，分出高下。', `平手那一行：${v}`);
    await p.reload(); await p.waitForFunction(() => window.__laundry && window.__laundry.showResult); await p.waitForTimeout(400);
    ok(cloud.plays.laundryin === 1, `從朋友連結進來只算一次（重新整理不重複算）：${cloud.plays.laundryin}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
    // 網址被亂改
    for (const [q, expect] of [['?from=zz&s=50', null], ['?from=s&s=999', '朋友拿到甲上「陽台閃電俠」換你收收看。'], ['?from=d&s=<b>', '朋友拿到丁「陽台在下雨」換你收收看。'], ['?s=80', null]]) {
      const o = await open(browser, { url: PAGE + q });
      const d = await o.p.evaluate(() => { const e = document.getElementById('dare'); return e.hidden ? null : e.textContent; });
      ok(d === expect, `網址 ${q} → ${d}`);
      ok(!o.errs.length, `網址 ${q} 沒有錯誤：${o.errs}`);
      await o.ctx.close();
    }
  }

  // ───── 4 分享頁 ─────
  if (want(4)) {
    console.log('4 分享頁');
    const { GRADES, QUIZ } = await import(path.join(ROOT, 'mini', 'laundry', 'grades.js'));
    for (const g of GRADES) {
      const dir = path.join(ROOT, 'mini', 'laundry', 'r', g.id);
      const html = fs.existsSync(path.join(dir, 'index.html')) ? fs.readFileSync(path.join(dir, 'index.html'), 'utf8') : '';
      ok(html.includes(`<meta property="og:title" content="我拿到${g.g}「${g.name}」，${QUIZ.cta}">`), `${g.id} 分享頁標題是現在的稱號（改了稱號要重跑 make_share_pages.cjs）`);
      ok(html.includes(`<meta property="og:image" content="${QUIZ.url}r/${g.id}/og.png">`) && html.includes(`<meta property="og:url" content="${QUIZ.url}r/${g.id}/">`), `${g.id} 預覽圖與網址標籤`);
      ok(html.includes('noindex'), `${g.id} 分享頁不給搜尋引擎收`);
      const png = fs.existsSync(path.join(dir, 'og.png')) ? fs.readFileSync(path.join(dir, 'og.png')) : Buffer.alloc(0);
      ok(png.length > 20000 && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, `${g.id} 預覽圖是 1200×630`);
    }
    const o = await open(browser, { url: PAGE + 'r/a/?s=80' });
    ok(o.p.url() === PAGE + '?from=a&s=80', `人點分享頁會被帶回遊戲：${o.p.url()}`);
    const d = await o.p.evaluate(() => document.getElementById('dare').textContent);
    ok(/看天收衣達人.*80%/.test(d), `帶回來後看得到朋友的成績：${d}`);
    await o.ctx.close();
    const o2 = await open(browser, { url: PAGE + 'r/d/' });
    ok(o2.p.url() === PAGE + '?from=d', `沒帶分數的分享頁也能轉：${o2.p.url()}`);
    await o2.ctx.close();
  }

  // ───── 5 舊版頁面配新程式 ─────
  if (want(5)) {
    console.log('5 舊版頁面（上一版 index.html）配新程式');
    let old = '';
    try { old = execSync('git show d45d4d5:mini/laundry/index.html', { cwd: ROOT, encoding: 'utf8' }); } catch { /* 沒有 git 歷史就跳過 */ }
    if (!old) console.log('  （拿不到上一版頁面，跳過）');
    else {
      const cloud = fakeCloud();
      const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
      await cloud.attach(ctx);
      await ctx.route('**/mini/laundry/old.html*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: old }));
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(String(e)));
      p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await p.goto(PAGE + 'old.html?from=s&s=95');
      await p.waitForFunction(() => window.__laundry && window.__laundry.showResult);
      const d = await p.evaluate(() => { const e = document.getElementById('dare'); return e && !e.hidden ? e.textContent : null; });
      ok(/陽台閃電俠.*95%/.test(d || ''), `舊頁面也看得到戰帖：${d}`);
      await result(p, SETS.a); await p.waitForTimeout(500);
      const info = await shareInfo(p);
      ok(!info.oldBtns, '舊的兩顆按鈕拿掉了');
      ok(/\/r\/a\/\?s=83$/.test(info.line) && info.verdict && info.next === 2, `舊頁面也有新的分享列、輸贏那一行、下一件：${info.verdict}`);
      for (const sel of ['#share .shr-line', '#share .shr-copy', '#btn-again']) ok(await reachable(p, sel), `舊頁面 ${sel} 按得到`);
      await p.screenshot({ path: `${out}/old_result.png` });
      ok(!errs.length, `沒有錯誤：${errs}`);
      await ctx.close();
    }
  }

  // ───── 6 各種手機尺寸 ─────
  if (want(6)) {
    console.log('6 各種手機尺寸');
    for (const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [844, 390], [1280, 800]]) {
      // 最擠的情況：有戰帖、有最高紀錄
      const o = await open(browser, { url: PAGE + '?from=b&s=66', vp: { width: w, height: h } });
      await result(o.p, SETS.a); await o.p.waitForTimeout(250);
      await o.p.evaluate(() => { document.getElementById('scr-result').hidden = true; document.getElementById('scr-title').hidden = false; });
      await o.p.waitForTimeout(600); // 等卡片彈出來的動畫跑完再量
      const t = await o.p.evaluate(() => {
        const b = document.getElementById('btn-start').getBoundingClientRect(), pn = document.getElementById('scr-title');
        return { fits: b.top >= 0 && b.bottom <= innerHeight, scroll: pn.scrollHeight > pn.clientHeight + 1, sx: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      await o.p.screenshot({ path: `${out}/size_${w}x${h}_title.png` });
      ok(t.fits, `${w}x${h} 開場不用捲就按得到開始鍵`);
      ok(!t.sx, `${w}x${h} 開場沒有橫向捲動`);
      await result(o.p, SETS.a); await o.p.waitForTimeout(700);
      await o.p.screenshot({ path: `${out}/size_${w}x${h}_result.png` });
      const r = await o.p.evaluate(() => {
        const pn = document.getElementById('scr-result'), img = document.getElementById('res-img').getBoundingClientRect();
        return { sx: document.documentElement.scrollWidth > innerWidth + 1 || pn.scrollWidth > pn.clientWidth + 1, imgW: Math.round(img.width), imgTop: Math.round(img.top) };
      });
      ok(!r.sx, `${w}x${h} 結果頁沒有橫向捲動`);
      ok(r.imgW >= 250 && r.imgTop >= 0, `${w}x${h} 結果卡看得到（寬 ${r.imgW}）`);
      for (const sel of ['#share .shr-line', '#share .shr-threads', '#share .shr-pic', '#share .shr-copy', '#btn-again', '#next a']) ok(await reachable(o.p, sel), `${w}x${h} ${sel} 捲得到、按得到`);
      ok(!o.errs.length, `${w}x${h} 沒有錯誤：${o.errs}`);
      await o.ctx.close();
    }
  }

  // ───── 7 雲端連不上 ─────
  if (want(7)) {
    console.log('7 雲端連不上');
    const cloud = fakeCloud(); cloud.down = true;
    const { ctx, p, errs } = await open(browser, { cloud, quiet: true });
    await p.evaluate(() => localStorage.setItem('sasa-mini-county', 'khh'));
    await p.click('#btn-start');
    await p.waitForSelector('#scr-round:not([hidden])');
    await result(p, SETS.b);
    await p.waitForFunction(() => /連不上/.test(document.getElementById('rally').textContent), null, { timeout: 8000 }).catch(() => {});
    const t = await p.evaluate(() => document.getElementById('rally').textContent);
    const info = await shareInfo(p);
    ok(/天氣台今天連不上/.test(t), `縣市大賽老實說沒加到：${t.slice(0, 40)}`);
    ok(info.img > 10000 && /\/r\/b\/\?s=75$/.test(info.line), '結果卡和分享照常');
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `\n有 ${fails.length} 項沒過：\n- ${fails.join('\n- ')}` : '\n全部通過');
  if (fails.length) process.exit(1);
})();
