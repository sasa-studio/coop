// 產生小檢定每個等第的「分享頁」和預覽圖。稱號寫在各作品的 grades.js，改了就重跑這支：
//   在 coop 根目錄開 python3 -m http.server 8765 後執行：node mini/tests/make_share_pages.cjs [laundry raincoat …]
// 每個等第產出兩個檔：
//   mini/<作品>/r/<等第 id>/index.html  靜態頁，只放預覽用的標籤（LINE／Threads／FB 的預覽機器人讀這個）；
//                                       人點進來會馬上被帶回作品首頁，網址帶 ?from=<等第>&s=<分數>，開場就看到朋友的成績。
//   mini/<作品>/r/<等第 id>/og.png      1200×630 預覽圖：左邊是遊戲畫面，右邊是稱號、沙沙的講評和「換你」。
// 這台機器要裝 Noto Serif TC 和 Noto Sans TC（google/fonts 的 ofl/notoseriftc、ofl/notosanstc，放進 ~/.fonts 後跑 fc-cache），
// 不然預覽圖的字會跟網站不一樣，所以沒裝就直接停下來。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const BASE = 'http://localhost:8765';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dataUri = (buf, type) => `data:${type};base64,${buf.toString('base64')}`;

// 把穿雨衣擺到某一晚的某個狀態拍一張（make_og.cjs 拍作品首頁的預覽圖也用這個）。
// set 直接蓋到遊戲狀態上（欄位見 raincoat.js 的 G）；坐墊是彈簧，要等它停，停了再蓋一次把時間和濕度擺回指定的值。
async function stageRaincoat(page, round, set) {
  await page.goto(`${BASE}/mini/raincoat/`);
  await page.waitForFunction(() => window.__raincoat && window.__raincoat.showResult);
  await page.click('#btn-start');
  await page.waitForSelector('#scr-round:not([hidden])');
  await page.evaluate((r) => { window.__raincoat.round = r; }, round);
  await page.click('#btn-go');
  await page.waitForTimeout(1100); // 等雨下滿畫面
  await page.evaluate((st) => Object.assign(window.__raincoat, st), set);
  await page.waitForTimeout(700);
  await page.evaluate((st) => Object.assign(window.__raincoat, st), set);
  await page.waitForTimeout(60);
  return page.screenshot({ type: 'png' });
}

// 把收衣服玩到第 round 個下午（0 起算，前面的下午放著讓它自己結束）、點掉 taps 件、等到這一回合的第 wait 秒拍一張
// （make_og.cjs 拍作品首頁的預覽圖也用這個）。
async function stageLaundry(page, round, wait, taps) {
  await page.goto(`${BASE}/mini/laundry/`);
  await page.waitForTimeout(500);
  await page.click('#btn-start');
  for (let r = 0; r <= round; r++) {
    await page.waitForSelector('#scr-round:not([hidden])');
    await page.click('#btn-go');
    if (r < round) await page.waitForFunction((n) => window.__laundry.results.length > n, r, { timeout: 30000 });
  }
  // 點掉幾件，畫面上才有衣服在飛、籃子裡有東西
  for (let k = 0; k < taps; k++) {
    const t = await page.evaluate(() => {
      const G = window.__laundry;
      const it = G.items.filter((i) => i.state === 'hang' && !i.neighbor && i.t !== 'sheet')[0];
      return it ? { x: it.x, y: it.y + it.h * 0.55 } : null;
    });
    if (t) await page.mouse.click(t.x, t.y);
    await page.waitForTimeout(170);
  }
  await page.waitForFunction((w) => window.__laundry.t >= w, wait, { timeout: 30000 });
  return page.screenshot({ type: 'png' });
}

// 各作品怎麼拍左邊那張遊戲畫面：回傳 { good, bad } 兩張 PNG（前兩個等第用 good、其他用 bad），
// 另外可以給 top（畫面往上切掉多少，預設 76，剛好切掉收衣服上面那排數字）和 bg（圖還沒蓋到的底色）。
const SHOOT = {
  async laundry(page) {
    return { good: await stageLaundry(page, 0, 3.4, 4), bad: await stageLaundry(page, 2, 8.3, 3) };
  },
  // 穿雨衣：直接把遊戲擺到想拍的那一刻（第幾晚、做到第幾步、淋多濕、紅燈剩幾秒）
  async raincoat(page) {
    return {
      // 第一晚：黃雨衣已經套好，只差蓋坐墊，紅燈還有四十幾秒
      good: await stageRaincoat(page, 0, { step: 4, prog: 0, parts: { top: true }, t: 5, wet: 0.05, say: '' }),
      // 第三晚：西北雨，安全帽脫了、雨衣還沒穿，正在套鞋套，紅燈剩 4 秒
      bad: await stageRaincoat(page, 2, { step: 3, prog: 1, parts: { pants: true, noHelmet: true }, t: 12, wet: 0.78, say: '' }),
      top: 40, bg: '#343949',
    };
  },
};

function ogHtml({ quiz, grade, shot, face, top = 76, bg = '#9fd6f5' }) {
  // 講評有逗號就在逗號後面換行（跟結果卡同一個斷法）
  const i = grade.say.indexOf('，');
  const say = i > 0 ? `${esc(grade.say.slice(0, i + 1))}<br>${esc(grade.say.slice(i + 1))}` : esc(grade.say);
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px;background:#f6efe3;color:#3b2a20;font-family:"Noto Sans TC",sans-serif;overflow:hidden}
.frame{position:absolute;left:22px;top:22px;width:1156px;height:586px;border:8px solid #3b2a20;border-radius:36px;background:#fffaf1;overflow:hidden}
.shot{position:absolute;left:0;top:0;width:360px;height:570px;border-right:7px solid #3b2a20;background:${bg} url("${shot}") 0 -${top}px/360px auto no-repeat}
.main{position:absolute;left:360px;top:0;width:780px;height:570px;padding:40px 0 0 46px}
.k{font-size:27px;font-weight:700;color:#e8743b;letter-spacing:.04em;white-space:nowrap}
h1{margin-top:6px;width:706px;font-family:"Noto Serif TC",serif;font-weight:900;font-size:118px;line-height:1.16;white-space:nowrap;letter-spacing:-.01em}
.say{margin-top:14px;font-size:35px;font-weight:700;line-height:1.42;max-width:470px;text-wrap:balance}
.cta{position:absolute;left:46px;bottom:38px;padding:12px 34px 14px;border:6px solid #3b2a20;border-radius:999px;background:#e8743b;color:#fff;
  font-size:40px;font-weight:900;box-shadow:0 7px 0 #3b2a20;white-space:nowrap}
.sasa{position:absolute;right:-14px;bottom:-20px;width:330px;height:330px}
.stamp{position:absolute;left:342px;bottom:36px;width:146px;height:146px;border:9px solid #c8402f;border-radius:50%;transform:rotate(-8deg);opacity:.93;
  display:flex;align-items:center;justify-content:center;color:#c8402f;font-family:"Noto Serif TC",serif;font-weight:900;line-height:1;
  box-shadow:inset 0 0 0 6px #fffaf1,inset 0 0 0 9px #c8402f;background:#fffaf1}
.stamp.one{font-size:86px;padding-bottom:8px}.stamp.two{font-size:56px;padding-bottom:5px}
</style></head><body><div class="frame">
<div class="shot"></div>
<div class="main">
  <p class="k">${esc(quiz.title)}・我的成績</p>
  <h1 id="name">${esc(grade.name)}</h1>
  <p class="say">${say}</p>
  <div class="cta">${esc(quiz.cta)}</div>
  <div class="stamp ${grade.g.length > 1 ? 'two' : 'one'}">${esc(grade.g)}</div>
  <img class="sasa" src="${face}" alt="">
</div>
</div></body></html>`;
}

function pageHtml({ quiz, grade }) {
  const title = `我拿到${grade.g}「${grade.name}」，${quiz.cta}`;
  const desc = `${quiz.title}：${quiz.pitch}`;
  const url = `${quiz.url}r/${grade.id}/`;
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<!-- 這一頁是 mini/tests/make_share_pages.cjs 產生的，不要手改；稱號改 ../../grades.js 後重跑 -->
<title>${esc(title)}｜${esc(quiz.title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex,follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="沙沙小檢定">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6efe3">
<script>
// 人點進來就直接帶去玩，把朋友的成績一起帶過去。預覽機器人不跑這段，只讀上面的標籤。
(function () {
  var s = (location.search.match(/[?&]s=(\\d{1,3})(?:&|$)/) || [])[1];
  location.replace('../../?from=${grade.id}' + (s ? '&s=' + s : ''));
})();
</script>
<style>
body{margin:0;background:#f6efe3;color:#3b2a20;font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;text-align:center}
main{max-width:420px;margin:0 auto;padding:48px 20px}
p{margin:0 0 10px;font-size:15px;line-height:1.6}
h1{margin:0 0 12px;font-size:26px;line-height:1.3;font-family:"Noto Serif TC","Songti TC",serif;font-weight:900}
a{display:block;margin-top:18px;padding:13px 16px;border:3px solid #3b2a20;border-radius:999px;background:#e8743b;color:#fff;font-size:17px;font-weight:800;text-decoration:none;box-shadow:0 4px 0 #3b2a20}
</style>
</head>
<body>
<main>
  <p>${esc(quiz.title)}</p>
  <h1>朋友拿到${esc(grade.g)}「${esc(grade.name)}」</h1>
  <p>${esc(quiz.pitch)}</p>
  <a href="../../?from=${grade.id}">${esc(quiz.cta)}</a>
</main>
</body>
</html>
`;
}

module.exports = { stageRaincoat, stageLaundry };

// 直接執行才產生分享頁（被 make_og.cjs 拿去用的時候不跑）
if (require.main === module) (async () => {
  const want = process.argv.slice(2);
  const quizzes = want.length ? want : Object.keys(SHOOT);
  const browser = await chromium.launch();
  const game = await browser.newContext({ viewport: { width: 400, height: 720 }, deviceScaleFactor: 2, hasTouch: true });
  // 拍遊戲畫面時不讓它去連雲端（計數、排行都不需要）
  await game.route(/googleapis\.com|firebasedatabase\.app/, (r) => r.abort());
  const og = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const id of quizzes) {
    if (!SHOOT[id]) { console.error(`不認得的作品：${id}`); process.exitCode = 1; continue; }
    const { QUIZ, GRADES } = await import(path.join(ROOT, 'mini', id, 'grades.js'));
    const gp = await game.newPage();
    const shots = await SHOOT[id](gp);
    await gp.close();
    for (const [gi, grade] of GRADES.entries()) {
      const dir = path.join(ROOT, 'mini', id, 'r', grade.id);
      fs.mkdirSync(dir, { recursive: true });
      const face = dataUri(fs.readFileSync(path.join(ROOT, 'mini', 'art', `sasa_${grade.face}_512.webp`)), 'image/webp');
      // 前兩個等第用順利的畫面，其他用狼狽的
      const shot = dataUri(gi < 2 ? shots.good : shots.bad, 'image/png');
      const p = await og.newPage();
      await p.setContent(ogHtml({ quiz: QUIZ, grade, shot, face, top: shots.top, bg: shots.bg }), { waitUntil: 'load' });
      const fonts = await p.evaluate(async () => {
        await document.fonts.ready;
        const has = (f) => { const c = document.createElement('canvas').getContext('2d'); c.font = `40px ${f}, monospace`; const a = c.measureText('沙沙abc').width; c.font = '40px monospace'; return a !== c.measureText('沙沙abc').width; };
        // 稱號太長就縮到放得下
        const h = document.getElementById('name'); let s = 118;
        while (h.scrollWidth > h.clientWidth && s > 60) { s -= 2; h.style.fontSize = s + 'px'; }
        return { serif: has('"Noto Serif TC"'), sans: has('"Noto Sans TC"'), size: s };
      });
      if (!fonts.serif || !fonts.sans) { console.error('這台機器沒有 Noto Serif TC／Noto Sans TC，預覽圖的字會跑掉。裝好再跑（見檔頭說明）。'); process.exit(1); }
      await p.screenshot({ path: path.join(dir, 'og.png'), type: 'png' });
      await p.close();
      fs.writeFileSync(path.join(dir, 'index.html'), pageHtml({ quiz: QUIZ, grade }));
      console.log(`${id}/r/${grade.id}  ${grade.g}「${grade.name}」 字級 ${fonts.size}  ${(fs.statSync(path.join(dir, 'og.png')).size / 1024).toFixed(0)} KB`);
    }
  }
  await browser.close();
})();
