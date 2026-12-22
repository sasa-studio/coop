// 小檢定共用的自動試玩（收衣服、穿雨衣和之後的新作品都用這一份；各作品的 *_playtest.cjs 只交代「怎麼玩」和假成績）。
// 雲端（匿名登入、遊玩計數、縣市大賽）用 fake_cloud.cjs 的假伺服器，不碰真資料。
// 一開始先查版本號（頁面與程式互相引用的 ?v= 要等於內容雜湊，見 stamp_versions.cjs），不對就不往下跑。
// 接著七段，ONLY=2,3 可以只跑其中幾段：
//   1 真的玩完三回合：結果卡、分享列、計數、縣市大賽
//   2 五個等第的結果頁：分享文字與網址、存圖、複製、再玩一次、個人紀錄
//   3 朋友戰帖：從分享連結進來的開場與輸贏那一行；網址被亂改也不會壞
//   4 分享頁：五個等第的靜態頁與預覽圖都在，人點進來會被帶回遊戲
//   5 舊版頁面（上線後幾分鐘內，回訪的人手上還是舊 HTML）配新程式也能用
//   6 各種手機尺寸：開場的開始鍵、結果頁的分享鍵都按得到，沒有橫向捲動
//   7 雲端連不上：照樣能玩到結果，只是不加分
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { fakeCloud } = require('./fake_cloud.cjs');
const { checkVersions } = require('./stamp_versions.cjs');
const ROOT = path.resolve(__dirname, '..', '..');

// cfg：{
//   id：作品代號（資料夾名）；hook：頁面上給測試讀狀態的全域變數名（__laundry）
//   mode、out：玩法（快手…）與截圖資料夾
//   play(p, mode, out)：從按下開始之後，把三回合真的玩完（結果頁出現前回來）
//   sets：{ s, a, b, c, d } 五組假成績（每組三回合，平均要落在那個等第）
//   oldHtml：上一版 index.html 所在的 commit，可以給好幾個（第 5 段每個都驗；沒有就跳過）
// }
async function runQuizSuite(cfg) {
  const { id, hook, mode, out } = cfg;
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
  const want = (n) => !ONLY.length || ONLY.includes(n);
  const PAGE = `http://localhost:8765/mini/${id}/`;
  const { QUIZ, GRADES } = await import(path.join(ROOT, 'mini', id, 'grades.js'));
  const gradeOf = (s) => GRADES.find((g) => s >= g.min);
  const avg = (R) => Math.round(R.reduce((a, r) => a + r.score, 0) / R.length);
  const SC = Object.fromEntries(Object.entries(cfg.sets).map(([k, R]) => [k, avg(R)]));
  const G = Object.fromEntries(GRADES.map((g) => [g.id, g]));
  fs.mkdirSync(out, { recursive: true });

  const fails = [];
  const ok = (cond, what) => { if (!cond) { fails.push(what); console.log('  ✗', what); } return cond; };
  // 版本號沒蓋對就先停：瀏覽器會拿到舊模組，後面測出來的結果也不準
  const stale = checkVersions(id);
  if (stale.length) { console.log(`版本號不對：\n- ${stale.join('\n- ')}\n請先跑 node mini/tests/stamp_versions.cjs`); process.exit(1); }
  for (const [k, s] of Object.entries(SC)) ok(gradeOf(s).id === k, `假成績 ${k} 的平均 ${s} 要落在等第 ${k}`);

  // 語系設成 UTF-8：容器預設語系不是 UTF-8 時，瀏覽器會把中文下載檔名換成 download，存圖那一項就驗不到
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const ready = (p) => p.waitForFunction((h) => window[h] && window[h].showResult, hook);
  async function open({ url = PAGE, vp = { width: 390, height: 780 }, cloud = fakeCloud(), quiet = false, routes } = {}) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, acceptDownloads: true });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await cloud.attach(ctx);
    if (routes) await routes(ctx);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error' && !(quiet && /Failed to load resource|ERR_FAILED/.test(m.text()))) errs.push(m.text()); });
    await p.goto(url);
    await ready(p);
    await p.waitForTimeout(300);
    return { ctx, p, errs, cloud };
  }
  const result = (p, R) => p.evaluate(([h, R]) => { const G = window[h]; G.results = R; G.showResult(); }, [hook, R]);
  const shareInfo = (p) => p.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const dec = (a) => (a ? decodeURIComponent(a.href.split('text=')[1] || '') : '');
    return {
      line: dec(q('#share .shr-line')), threads: dec(q('#share .shr-threads')), lineHref: q('#share .shr-line') ? q('#share .shr-line').href : '',
      verdict: q('#res-line') ? q('#res-line').textContent : null, img: q('#res-img').src.length, alt: q('#res-img').alt,
      oldBtns: !!(q('#btn-share') || q('#btn-save')), next: document.querySelectorAll('#next a').length,
    };
  });
  // 元素有沒有完整落在畫面裡（先捲到它）
  const reachable = (p, sel) => p.evaluate((sel) => {
    const el = document.querySelector(sel); if (!el) return false;
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
  }, sel);
  const shareUrl = (k) => `${QUIZ.url}r/${k}/?s=${SC[k]}`;
  const dareText = (k, s) => `朋友拿到${G[k].g}「${G[k].name}」` + (s === null ? `${QUIZ.cta}。` : `${QUIZ.unit} ${s}%。${QUIZ.cta}。`);

  // ───── 1 真的玩完 ─────
  if (want(1)) {
    console.log(`1 真的玩完三回合（${mode}）`);
    const { ctx, p, errs, cloud } = await open();
    await p.screenshot({ path: `${out}/0_title.png` });
    await p.click('#btn-start');
    await cfg.play(p, mode, out);
    await p.waitForSelector('#scr-result:not([hidden])', { timeout: 20000 });
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/9_result.png` });
    const res = await p.evaluate((h) => window[h].results, hook);
    const info = await shareInfo(p);
    const score = avg(res), g = gradeOf(score);
    console.log('  三回合', JSON.stringify(res.map((r) => r.score)), '平均', score, g.g, g.name);
    ok(res.length === 3, '三回合都有結果');
    ok(info.img > 10000, '結果卡有畫出來');
    ok(info.line.endsWith(`${QUIZ.url}r/${g.id}/?s=${score}`), `LINE 分享帶等第分享頁網址：${info.line}`);
    ok(info.line.includes(`「${g.name}」`) && info.line.includes(`${score}%`) && info.threads === info.line, '分享文字帶稱號和分數，Threads 同一段');
    ok(info.alt.includes(g.name), `結果卡的替代文字：${info.alt}`);
    ok(info.next === QUIZ.next.length, '結果頁有別件作品和拔河的入口');
    // 縣市大賽：第一次要選縣市
    await p.selectOption('#rally-pick', 'tnn');
    await p.click('#rally-go');
    await p.waitForFunction(() => /臺南市加了/.test(document.getElementById('rally').textContent), null, { timeout: 5000 }).catch(() => {});
    const rallyText = await p.evaluate(() => document.getElementById('rally').textContent);
    ok(/你替臺南市加了 \d+ 分/.test(rallyText), `縣市大賽加分：${rallyText.slice(0, 40)}`);
    await p.waitForTimeout(300);
    ok(cloud.plays[id] === 1 && cloud.plays[`${id}g${g.id}`] === 1, `計數：開始 1 次、等第 1 次（${JSON.stringify(cloud.plays)}）`);
    ok(Object.values(cloud.rally).some((w) => w.tnn >= 5), '縣市積分有寫進去');
    ok(!cloud.denied.length, `沒有被規則擋：${cloud.denied}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  // ───── 2 五個等第的結果頁 ─────
  if (want(2)) {
    console.log('2 五個等第的結果頁');
    const { ctx, p, errs, cloud } = await open();
    for (const k of ['c', 'a', 's', 'b', 'd']) {
      await result(p, cfg.sets[k]);
      await p.waitForTimeout(500);
      const info = await shareInfo(p);
      ok(info.line.endsWith(shareUrl(k)), `${k} 分享網址對：${info.line.slice(-56)}`);
      ok(info.line.startsWith(`我的${QUIZ.short}拿到${G[k].g}「${G[k].name}」，${QUIZ.unit} ${SC[k]}%。${SC[k] >= QUIZ.hi ? QUIZ.tails.good : QUIZ.tails.bad}`), `${k} 分享文字：${info.line.slice(0, 60)}`);
      ok(info.lineHref.startsWith('https://line.me/R/share?text='), `${k} LINE 連結格式`);
      const src = await p.evaluate(() => document.getElementById('res-img').src);
      fs.writeFileSync(`${out}/card_${k}.png`, Buffer.from(src.split(',')[1], 'base64'));
      if (k === 'c') ok(info.verdict === '傳給朋友，看誰比較厲害。', `第一次玩的那一行：${info.verdict}`);
      if (k === 'a') ok(info.verdict === `個人新紀錄：${QUIZ.unit} ${SC.a}%（之前最高 ${SC.c}%）。`, `破紀錄那一行：${info.verdict}`);
      if (k === 'b') ok(info.verdict === `你的最高紀錄是 ${SC.s}%，這次 ${SC.b}%。`, `沒破紀錄那一行：${info.verdict}`);
    }
    console.log('  等第:分數', Object.entries(SC).map(([k, s]) => `${k}:${s}`).join(' '));
    // 複製連結
    await p.click('#share .shr-copy');
    await p.waitForTimeout(200);
    const msg = await p.evaluate(() => document.querySelector('#share .shr-msg').textContent);
    ok(/已複製/.test(msg), `複製連結有回應：${msg}`);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(clip.endsWith(shareUrl('d')), `剪貼簿內容：${clip.slice(-44)}`);
    // 存圖
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('#share .shr-pic')]);
    ok(dl && dl.suggestedFilename() === QUIZ.saveName, `存圖會下載：${dl && dl.suggestedFilename()}`);
    await p.waitForTimeout(400);
    ok(cloud.plays[`${id}share`] === 1, `分享只算一次（同一張結果按兩個鈕）：${cloud.plays[`${id}share`]}`);
    for (const sel of ['#share .shr-line', '#share .shr-threads', '#share .shr-pic', '#share .shr-copy', '#btn-again']) ok(await reachable(p, sel), `${sel} 捲得到、按得到`);
    // 再玩一次
    await p.click('#btn-again');
    await p.waitForSelector('#scr-round:not([hidden])');
    const st = await p.evaluate((h) => ({ n: window[h].results.length, best: document.getElementById('best').textContent }), hook);
    ok(st.n === 0, `${QUIZ.again}會從第一回合重來`);
    ok(st.best === `你的最高紀錄：${G.s.g}「${G.s.name}」${SC.s}%`, `開場記得最高紀錄：${st.best}`);
    await p.waitForTimeout(300);
    ok(cloud.plays[`${id}again`] === 1 && cloud.plays[id] === 1, `再玩有計數：${JSON.stringify(cloud.plays)}`);
    ok(!cloud.denied.length, `沒有被規則擋：${cloud.denied}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  // ───── 3 朋友戰帖 ─────
  if (want(3)) {
    console.log('3 朋友戰帖');
    const { ctx, p, errs, cloud } = await open({ url: `${PAGE}?from=a&s=${SC.a}` });
    const dare = await p.evaluate(() => { const d = document.getElementById('dare'); return { hidden: d.hidden, text: d.textContent }; });
    ok(!dare.hidden && dare.text === dareText('a', SC.a), `開場有朋友的成績：${dare.text}`);
    await p.screenshot({ path: `${out}/dare_title.png` });
    ok(await reachable(p, '#btn-start'), '有戰帖時開始鍵還是按得到');
    await result(p, cfg.sets.s); await p.waitForTimeout(300);
    let v = (await shareInfo(p)).verdict;
    ok(v === `你 ${SC.s}%，朋友 ${SC.a}%。你贏了，傳回去給他看。`, `贏的那一行：${v}`);
    await result(p, cfg.sets.b); await p.waitForTimeout(300);
    v = (await shareInfo(p)).verdict;
    ok(v === `你 ${SC.b}%，朋友 ${SC.a}%，還差 ${SC.a - SC.b}%。${QUIZ.again}，討回來。`, `輸的那一行：${v}`);
    await result(p, cfg.sets.a); await p.waitForTimeout(300);
    v = (await shareInfo(p)).verdict;
    ok(v === `你跟朋友一樣是 ${SC.a}%。${QUIZ.again}，分出高下。`, `平手那一行：${v}`);
    await p.reload(); await ready(p); await p.waitForTimeout(400);
    ok(cloud.plays[`${id}in`] === 1, `從朋友連結進來只算一次（重新整理不重複算）：${cloud.plays[`${id}in`]}`);
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
    // 網址被亂改
    for (const [q, expect] of [['?from=zz&s=50', null], ['?from=s&s=999', dareText('s', null)], ['?from=d&s=<b>', dareText('d', null)], [`?from=d&s=${SC.s}`, dareText('d', null)], ['?s=80', null]]) {
      const o = await open({ url: PAGE + q });
      const d = await o.p.evaluate(() => { const e = document.getElementById('dare'); return e.hidden ? null : e.textContent; });
      ok(d === expect, `網址 ${q} → ${d}`);
      ok(!o.errs.length, `網址 ${q} 沒有錯誤：${o.errs}`);
      await o.ctx.close();
    }
  }

  // ───── 4 分享頁 ─────
  if (want(4)) {
    console.log('4 分享頁');
    for (const g of GRADES) {
      const dir = path.join(ROOT, 'mini', id, 'r', g.id);
      const html = fs.existsSync(path.join(dir, 'index.html')) ? fs.readFileSync(path.join(dir, 'index.html'), 'utf8') : '';
      ok(html.includes(`<meta property="og:title" content="我拿到${g.g}「${g.name}」，${QUIZ.cta}">`), `${g.id} 分享頁標題是現在的稱號（改了稱號要重跑 make_share_pages.cjs）`);
      ok(html.includes(`<meta property="og:image" content="${QUIZ.url}r/${g.id}/og.png">`) && html.includes(`<meta property="og:url" content="${QUIZ.url}r/${g.id}/">`), `${g.id} 預覽圖與網址標籤`);
      ok(html.includes('noindex'), `${g.id} 分享頁不給搜尋引擎收`);
      const png = fs.existsSync(path.join(dir, 'og.png')) ? fs.readFileSync(path.join(dir, 'og.png')) : Buffer.alloc(24);
      ok(png.length > 20000 && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, `${g.id} 預覽圖是 1200×630`);
      ok(fs.existsSync(path.join(ROOT, 'mini', 'art', `sasa_${g.face}_512.webp`)), `${g.id} 結果卡要用的大圖 sasa_${g.face}_512.webp 在`);
    }
    const o = await open({ url: `${PAGE}r/a/?s=${SC.a}` });
    ok(o.p.url() === `${PAGE}?from=a&s=${SC.a}`, `人點分享頁會被帶回遊戲：${o.p.url()}`);
    const d = await o.p.evaluate(() => document.getElementById('dare').textContent);
    ok(d === dareText('a', SC.a), `帶回來後看得到朋友的成績：${d}`);
    await o.ctx.close();
    const o2 = await open({ url: `${PAGE}r/d/` });
    ok(o2.p.url() === `${PAGE}?from=d`, `沒帶分數的分享頁也能轉：${o2.p.url()}`);
    await o2.ctx.close();
  }

  // ───── 5 舊版頁面配新程式 ─────
  if (want(5)) {
    console.log('5 舊版頁面（上一版 index.html）配新程式');
    for (const rev of [].concat(cfg.oldHtml || [])) {
      let old = '';
      try { old = execSync(`git show ${rev}:mini/${id}/index.html`, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* 沒有 git 歷史就跳過 */ }
      if (!old) { console.log(`  （拿不到 ${rev} 那一版頁面，跳過）`); continue; }
      const { ctx, p, errs } = await open({
        url: `${PAGE}old.html?from=s&s=${SC.s}`,
        routes: (c) => c.route(`**/mini/${id}/old.html*`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: old })),
      });
      const d = await p.evaluate(() => { const e = document.getElementById('dare'); return e && !e.hidden ? e.textContent : null; });
      ok(d === dareText('s', SC.s), `${rev} 舊頁面也看得到戰帖：${d}`);
      ok(await reachable(p, '#btn-start'), `${rev} 舊頁面的開始鍵按得到`);
      await p.screenshot({ path: `${out}/old_${rev}_title.png` });
      await result(p, cfg.sets.a); await p.waitForTimeout(500);
      const info = await shareInfo(p);
      ok(!info.oldBtns, `${rev} 舊的兩顆按鈕拿掉了`);
      ok(info.line.endsWith(shareUrl('a')) && info.verdict && info.next === QUIZ.next.length, `${rev} 舊頁面也有新的分享列、輸贏那一行、別件入口：${info.verdict}`);
      for (const sel of ['#share .shr-line', '#share .shr-copy', '#btn-again']) ok(await reachable(p, sel), `${rev} 舊頁面 ${sel} 按得到`);
      await p.screenshot({ path: `${out}/old_${rev}_result.png` });
      ok(!errs.length, `${rev} 沒有錯誤：${errs}`);
      await ctx.close();
    }
    if (![].concat(cfg.oldHtml || []).length) console.log('  （沒有指定上一版頁面，跳過）');
  }

  // ───── 6 各種手機尺寸 ─────
  if (want(6)) {
    console.log('6 各種手機尺寸');
    for (const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [844, 390], [1280, 800]]) {
      // 最擠的情況：有戰帖、有最高紀錄
      const o = await open({ url: `${PAGE}?from=b&s=${SC.b}`, vp: { width: w, height: h } });
      await result(o.p, cfg.sets.a); await o.p.waitForTimeout(250);
      // 開場面板是測試自己硬切回來的，補一個 resize 讓頁面重新判斷「面板上緣站不站得下沙沙」
      await o.p.evaluate(() => { document.getElementById('scr-result').hidden = true; document.getElementById('scr-title').hidden = false; dispatchEvent(new Event('resize')); });
      await o.p.waitForTimeout(1100); // 等卡片彈出來、沙沙跳上來的動畫跑完再量
      const t = await o.p.evaluate(() => {
        const b = document.getElementById('btn-start').getBoundingClientRect();
        const m = document.querySelector('#scr-title .mascot');
        const mr = m && getComputedStyle(m).display !== 'none' ? m.getBoundingClientRect() : null;
        return { fits: b.top >= 0 && b.bottom <= innerHeight, sx: document.documentElement.scrollWidth > innerWidth + 1, mascot: mr ? Math.round(mr.top) : null };
      });
      await o.p.screenshot({ path: `${out}/size_${w}x${h}_title.png` });
      ok(t.fits, `${w}x${h} 開場不用捲就按得到開始鍵`);
      ok(!t.sx, `${w}x${h} 開場沒有橫向捲動`);
      ok(t.mascot === null || t.mascot >= 0, `${w}x${h} 開場面板上的沙沙沒有超出畫面上緣（${t.mascot}）`);
      await result(o.p, cfg.sets.a); await o.p.waitForTimeout(700);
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
    const { ctx, p, errs } = await open({ cloud, quiet: true });
    await p.evaluate(() => localStorage.setItem('sasa-mini-county', 'khh'));
    await p.click('#btn-start');
    await p.waitForSelector('#scr-round:not([hidden])');
    await result(p, cfg.sets.b);
    await p.waitForFunction(() => /連不上/.test(document.getElementById('rally').textContent), null, { timeout: 8000 }).catch(() => {});
    const t = await p.evaluate(() => document.getElementById('rally').textContent);
    const info = await shareInfo(p);
    ok(/天氣台今天連不上/.test(t), `縣市大賽老實說沒加到：${t.slice(0, 40)}`);
    ok(info.img > 10000 && info.line.endsWith(shareUrl('b')), '結果卡和分享照常');
    ok(!errs.length, `沒有錯誤：${errs}`);
    await ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `\n有 ${fails.length} 項沒過：\n- ${fails.join('\n- ')}` : '\n全部通過');
  if (fails.length) process.exit(1);
}
module.exports = { runQuizSuite };
