// 拔河自動試玩（假資料 ?mock，假後端照真規則擋）：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/tug_playtest.cjs [輸出資料夾]
//   只跑其中幾段：ONLY=2,3 node mini/tests/tug_playtest.cjs
// 一、主流程（手機直向）：搗蛋（沒選齊就想進場）、改邊、抓拍的人、狂點的人、亂按的人、把力氣用光的人、分享、重新整理。
//     檢查：無 console 錯誤、抓拍出力遠大於狂點／亂按、假後端沒有擋到正常玩家、戰報卡與分享按鈕出得來、頂端沒有空白橫條。
// 二、版面：小手機、矮螢幕、橫向，一般與「沒力了」兩種狀態，所有按鈕都要在畫面內。
// 三、換回合（把時鐘撥到回合結束前）：力氣回滿、比分加一回合、宣布上一回合結果。
// 四、只有自己一個人（?mock=solo）：戰報卡按鈕變成「找對手來拉」。
// 五、隊長站位：每一週的兩位隊長、繩子在最左／中間／最右、兩種手機寬度，隊長的尾巴和手都不能被螢幕邊切到。
// 每一段都把頁面的時鐘固定在指定時刻開始（之後照常走），結果才不會跟「剛好在回合的第幾分鐘跑測試」有關。
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp/tug_shots';
require('fs').mkdirSync(out, { recursive: true });
const PAGE = 'http://localhost:8765/mini/tug/?mock';
const errs = [];
const only = (process.env.ONLY || '').split(',').filter(Boolean);
const run = (n) => !only.length || only.includes(String(n));
const watch = (p, tag) => {
  p.on('pageerror', (e) => errs.push(`${tag} ${e}`));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(`${tag} ${m.text()}`); });
};
// 這些按鈕有沒有整顆在畫面內（回傳不在畫面內的）
const offscreen = (p, ids) => p.evaluate((ids) => ids.filter((id) => {
  const el = document.getElementById(id); if (!el) return true;
  const r = el.getBoundingClientRect();
  return !(r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5);
}), ids);
const join = async (p, side = 'a', county = 'tnn') => {
  await p.waitForSelector('#sh-join:not([hidden])');
  await p.click(`#j-${side}`);
  await p.selectOption('#j-county', county);
  await p.click('#j-go');
  await p.waitForSelector('#sh-join', { state: 'hidden' });
};
// 在頁面裡排好時間點按（比從外面一下一下送準）。mode：beat＝每拍都抓準、spam＝每 80ms 一下、random＝0.3～1 秒亂按
const tapMany = (p, mode, n) => p.evaluate(([mode, n]) => new Promise((done) => {
  const S = window.__tug, btn = document.getElementById('btn-pull');
  const fire = () => btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  let i = 0;
  const next = () => {
    if (i++ >= n) { done(); return; }
    let wait;
    if (mode === 'beat') { const { k, period } = S.beat; wait = (Math.ceil(k + 0.05) - k) * period * 1000; }
    else if (mode === 'spam') wait = 80;
    else wait = 300 + Math.random() * 700;
    setTimeout(() => { fire(); next(); }, wait);
  };
  next();
}), [mode, n]);
const at = (p, hhmmss) => p.clock.install({ time: new Date(`2026-12-22T${hhmmss}+08:00`) });
const at2 = (p, iso) => p.clock.setFixedTime(new Date(`${iso}+08:00`)); // 同一頁已經裝過時鐘，之後改日期用這個
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sasa-tug-2')))));

(async () => {
  const b = await chromium.launch();

  // ───────── 一、主流程 ─────────
  if (run(1)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const p = await ctx.newPage(); watch(p, '[主流程]');
    await at(p, '12:00:20'); // 回合剛開始：整段流程（約 3 分鐘）都在同一回合裡
    await p.goto(PAGE);
    await p.waitForSelector('#sh-join:not([hidden])');
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/1_join.png` });
    if (await p.isVisible('#champ')) errs.push('沒有上週冠軍時，頂端還是多一條空白橫條');
    // 搗蛋：沒選齊就想進場
    await p.click('#j-go');
    if (await p.isHidden('#sh-join')) errs.push('什麼都沒選也能加入');
    await p.click('#j-b');
    if (await p.isHidden('#sh-join')) errs.push('點一邊就直接加入了（應該還能改）');
    await p.click('#j-go');
    if (await p.isHidden('#sh-join')) errs.push('沒選縣市也能加入');
    if (!(await p.textContent('#j-go')).includes('縣市')) errs.push('確定鈕沒有說還缺縣市');
    // 改邊、選縣市、確定
    await p.click('#j-a');
    await p.selectOption('#j-county', 'tnn');
    if (!(await p.textContent('#j-go')).includes('加入')) errs.push('選齊了確定鈕沒有變成「加入」');
    await p.screenshot({ path: `${out}/1b_ready.png` });
    await p.click('#j-go');
    await p.waitForSelector('#sh-join', { state: 'hidden' });
    const me0 = await saved(p);
    if (me0.side !== 'a' || me0.county !== 'tnn') errs.push(`加入的隊伍或縣市不對 ${JSON.stringify(me0)}`);
    const off0 = await offscreen(p, ['btn-pull', 'btn-map', 'btn-card', 'btn-help', 'btn-sound']);
    if (off0.length) errs.push(`按鈕跑出畫面 ${off0}`);
    if (!(await p.textContent('#me-line')).includes('圓圈')) errs.push('新手沒有看到怎麼按的提示');
    // 玩法說明打得開、關得掉
    await p.click('#btn-help');
    if (await p.isHidden('#sh-help')) errs.push('玩法說明打不開');
    await p.click('#sh-help [data-close]');
    if (await p.isVisible('#sh-help')) errs.push('玩法說明關不掉');

    const power = async () => (await saved(p)).pulls;
    const stam = () => p.evaluate(() => window.__tug.rhythm().stamina);
    const kinds = [];
    await p.exposeFunction('noteKind', (k) => kinds.push(k));
    await p.evaluate(() => { const S = window.__tug; let last = null; setInterval(() => { if (S.judge && S.judge !== last) { last = S.judge; window.noteKind(S.judge.kind); } }, 20); });

    let p0 = await power(); await tapMany(p, 'beat', 12); const pBeat = (await power()) - p0;
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/2_beat.png` });
    if ((await p.textContent('#me-line')).includes('圓圈')) errs.push('抓準 12 拍了，新手提示還沒收起來');
    if (!/這回合 \d+/.test(await p.textContent('#c-a'))) errs.push('比分下面沒有這回合的出力');
    p0 = await power(); await tapMany(p, 'spam', 40); const pSpam = (await power()) - p0;
    await p.screenshot({ path: `${out}/3_spam.png` });
    p0 = await power(); await tapMany(p, 'random', 12); const pRand = (await power()) - p0;
    console.log(JSON.stringify({ 抓拍12下: pBeat.toFixed(1), 狂點40下: pSpam.toFixed(1), 亂按12下: pRand.toFixed(1), 判定: kinds.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {}) }));
    if (pBeat < 25) errs.push(`抓拍 12 下只出力 ${pBeat}`);
    if (pSpam > 3) errs.push(`狂點 40 下竟然出力 ${pSpam}`);
    if (pRand > pBeat * 0.6) errs.push(`亂按（${pRand}）跟抓拍（${pBeat}）差不多`);
    // 等送出：假後端照規則擋，正常玩家不應該被擋
    await p.waitForTimeout(5000);
    const st = await p.evaluate(() => ({ pend: window.__tug.pendTotal(), pos: window.__tug.pos.value }));
    // 把力氣用光：剩下的全部抓拍按掉，之後再按要顯示沒力了、出力不再增加
    const left = await stam();
    await tapMany(p, 'beat', left + 3);
    const afterTired = await power(); await tapMany(p, 'beat', 3);
    if ((await power()) !== afterTired) errs.push('沒力了還能出力');
    if ((await stam()) !== 0) errs.push('力氣沒有用完');
    await p.waitForTimeout(200);
    const stText = await p.textContent('#st-num');
    if (!stText.includes('救兵') || !(await p.textContent('#btn-pull')).includes('沒力了')) errs.push('力氣條沒顯示用完');
    const offT = await offscreen(p, ['btn-pull', 'btn-rescue', 'btn-mini', 'btn-map', 'btn-card']);
    if (offT.length) errs.push(`沒力了的時候按鈕跑出畫面 ${offT}`);
    if (!/\/mini\/(laundry|raincoat)\/$/.test(await p.getAttribute('#btn-mini', 'href').then((h) => new URL(h, 'http://x/mini/tug/').pathname))) errs.push('沒力時沒有導去小檢定');
    await p.screenshot({ path: `${out}/4_tired.png` });
    // 送完全部（一次最多 30、每 2.2 秒一次），假後端不能擋到
    for (let i = 0; i < 40 && (await p.evaluate(() => window.__tug.pendTotal())) >= 1; i++) await p.waitForTimeout(1000);
    const denied = await p.evaluate(() => window.__tugMock.denied);
    if (denied) errs.push(`正常玩家被規則擋了 ${denied} 次`);
    await p.click('#btn-map'); await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}/5_map.png` });
    if (!(await p.$('#m-list li.me'))) errs.push('縣市清單沒有標出自己的縣市');
    await p.click('#sh-map [data-close]');
    // 找救兵 → 戰報卡 → 分享按鈕
    await p.click('#btn-rescue'); await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}/6_card.png`, fullPage: true });
    const cardLen = await p.evaluate(() => document.getElementById('c-img').src.length);
    if (cardLen < 10000) errs.push('戰報卡沒畫出來');
    // 分享網址要是「這一週、自己那一邊」的分享頁（預覽圖才會是這一週的題目），而且那一頁真的存在
    const shareUrl = 'https://sasa-games.web.app/mini/tug/w/2026w51/a/';
    for (const [sel, host] of [['#share .shr-line', 'line.me'], ['#share .shr-threads', 'threads.net']]) {
      const href = (await p.getAttribute(sel, 'href')) || '';
      if (!href.includes(host) || !href.endsWith(encodeURIComponent(shareUrl)) || !href.includes(encodeURIComponent('南部粽派'))) errs.push(`${sel} 的分享連結不對：${decodeURIComponent(href).slice(0, 160)}`);
    }
    const sharePage = await p.request.get(shareUrl.replace('https://sasa-games.web.app', 'http://localhost:8765'));
    if (!sharePage.ok() || !(await sharePage.text()).includes('我是南部粽派，你站哪邊？')) errs.push(`分享出去的網址沒有對應的分享頁：${shareUrl}`);
    await p.click('#share .shr-copy'); await p.waitForTimeout(300);
    if (!(await p.textContent('#share .shr-msg')).trim()) errs.push('按複製連結沒有任何回應');
    await p.click('#sh-card [data-close]');
    // 重新整理：隊伍留著、這回合力氣不會回滿
    await p.reload(); await p.waitForTimeout(1500);
    if (await p.isVisible('#sh-join')) errs.push('重新整理後又要選邊');
    const st2 = await stam();
    if (st2 !== 0) errs.push(`重新整理後力氣回到 ${st2}`);
    console.log(JSON.stringify({ ...st, denied, 力氣用完後重新整理: st2, cardLen }));
    await ctx.close();
  }

  // ───────── 二、版面 ─────────
  for (const [w, h] of run(2) ? [[320, 568], [360, 560], [375, 667], [430, 932], [844, 390], [1280, 800]] : []) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000 });
    const p = await ctx.newPage(); watch(p, `[${w}x${h}]`);
    await at(p, '13:22:00'); // 這個時刻有「突發天氣」橫幅；再把「上週冠軍」橫幅也打開，量最擠的狀態
    await p.goto(PAGE);
    await p.waitForSelector('#sh-join:not([hidden])');
    const crowd = () => p.evaluate(() => { const c = document.getElementById('champ'); c.textContent = '上週冠軍：南部粽派（南部粽 vs 北部粽，贏的回合 512:496）看戰報 ›'; c.hidden = false; });
    // 選邊視窗裡的東西都要按得到（視窗內可以捲，但確定鈕要一直看得到）
    await p.click('#j-b');
    const offJ = await offscreen(p, ['j-go']);
    if (offJ.length) errs.push(`${w}x${h} 選邊視窗的確定鈕不在畫面內`);
    await p.selectOption('#j-county', 'khh');
    await p.click('#j-go');
    await p.waitForSelector('#sh-join', { state: 'hidden' });
    await crowd();
    await p.waitForTimeout(300);
    if (!(await p.isVisible('#weather'))) errs.push(`${w}x${h} 突發天氣橫幅沒出現（測試時刻選錯了）`);
    let off = await offscreen(p, ['btn-pull', 'btn-map', 'btn-card', 'btn-help', 'btn-sound', 'cv', 'champ', 'weather']);
    if (off.length) errs.push(`${w}x${h} 跑出畫面：${off}`);
    const cvH = await p.evaluate(() => document.getElementById('cv').getBoundingClientRect().height);
    if (cvH < 130) errs.push(`${w}x${h} 場地只剩 ${cvH}px 高`);
    await p.screenshot({ path: `${out}/L_${w}x${h}_play.png` });
    // 直接把這回合力氣記成用完，重新整理看「沒力了」的版面
    await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('sasa-tug-2')); const m = JSON.parse(localStorage.getItem(k)); m.st.used = 120; localStorage.setItem(k, JSON.stringify(m)); });
    await p.reload(); await p.waitForTimeout(900);
    await crowd(); await p.waitForTimeout(200);
    off = await offscreen(p, ['btn-pull', 'btn-rescue', 'btn-mini', 'btn-map', 'btn-card', 'cv', 'champ', 'weather']);
    const cvT = await p.evaluate(() => document.getElementById('cv').getBoundingClientRect().height);
    if (cvT < 130) errs.push(`${w}x${h} 沒力了的時候場地只剩 ${cvT}px 高`);
    if (off.length) errs.push(`${w}x${h} 沒力了的時候跑出畫面：${off}`);
    await p.screenshot({ path: `${out}/L_${w}x${h}_tired.png` });
    await ctx.close();
  }

  // ───────── 三、換回合 ─────────
  if (run(3)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const p = await ctx.newPage(); watch(p, '[換回合]');
    await at(p, '12:09:35'); // 回合結束前 25 秒
    await p.goto(PAGE);
    await join(p, 'a', 'tnn');
    await tapMany(p, 'beat', 6);
    const before = await p.evaluate(() => ({ round: window.__tug.round, score: window.__tug.score.a + window.__tug.score.b, stam: window.__tug.rhythm().stamina }));
    if (before.stam >= 120) errs.push('換回合測試：沒有按到');
    if (!(await p.evaluate(() => document.getElementById('r-left').classList.contains('sprint')))) errs.push('最後一分鐘倒數沒有變紅');
    await p.clock.runFor(27000); // 跨過 12:10:00
    // 換回合 5 秒後宣布上一回合結果（橫幅只停幾秒，所以一秒一秒往前看）
    let after = null;
    for (let i = 0; i < 15; i++) {
      await p.clock.runFor(1000);
      after = await p.evaluate(() => { const S = window.__tug; return { round: S.round, score: S.score.a + S.score.b, banner: S.banner && S.banner.l1, l2: S.banner && S.banner.l2 }; });
      if (after.banner) break;
    }
    await p.clock.runFor(700); // 讓橫幅彈下來再截圖
    await p.screenshot({ path: `${out}/7_round_result.png` });
    await p.click('#btn-pull'); // 新回合按一下，力氣要是新的一條
    const stamNew = await p.evaluate(() => window.__tug.rhythm().stamina);
    console.log(JSON.stringify({ 換回合: after, 新回合力氣: stamNew }));
    if (after.round !== before.round + 1) errs.push(`回合沒有往下一回合 ${before.round} → ${after.round}`);
    if (after.score !== before.score + 1 && !/平手/.test(after.banner || '')) errs.push(`比分沒有加一回合 ${before.score} → ${after.score}`);
    if (!/贏下這回合|平手/.test(after.banner || '')) errs.push(`沒有宣布上一回合結果：${after.banner}`);
    if (stamNew < 119) errs.push(`換回合後力氣沒有回滿：${stamNew}`);
    await ctx.close();
  }

  // ───────── 四、只有自己一個人 ─────────
  if (run(4)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const p = await ctx.newPage(); watch(p, '[一個人]');
    await at(p, '12:03:00');
    await p.goto(PAGE + '=solo');
    await join(p, 'b', 'none');
    if ((await saved(p)).county !== '') errs.push('選「不在台灣／不想說」還是記了縣市');
    await tapMany(p, 'beat', 4);
    await p.waitForTimeout(1500);
    const cardText = await p.textContent('#btn-card');
    if (!cardText.includes('找對手')) errs.push(`對面沒人時，戰報卡按鈕沒有變成找對手：${cardText}`);
    await p.click('#btn-card'); await p.waitForTimeout(500);
    const href = decodeURIComponent((await p.getAttribute('#share .shr-line', 'href')) || '');
    if (!href.includes('還沒有人敢來拉')) errs.push(`對面沒人時的分享文字不對：${href}`);
    if (!href.endsWith('/mini/tug/w/2026w51/b/')) errs.push(`站另一邊的人，分享網址沒有換成那一邊：${href}`);
    await p.screenshot({ path: `${out}/8_solo_card.png`, fullPage: true });
    // 從分享頁被帶進來（網址帶 ?in=）：進來以後網址要清乾淨，其他參數留著，畫面照常
    await p.goto(PAGE + '=solo&in=a');
    await p.waitForFunction(() => window.__tug);
    const search = await p.evaluate(() => location.search);
    if (search !== '?mock=solo') errs.push(`從分享頁進來以後，網址沒有清乾淨：${search}`);
    if (await p.isVisible('#sh-join')) errs.push('已經選過邊的人從分享頁進來，又被要求選邊');
    // 沒寫題目的週（用 default）沒有分享頁：分享網址要退回拔河首頁
    await at2(p, '2027-03-02T12:03:00');
    await p.goto(PAGE + '=solo');
    await join(p, 'a', 'none');
    await p.click('#btn-card'); await p.waitForTimeout(500);
    const href2 = decodeURIComponent((await p.getAttribute('#share .shr-line', 'href')) || '');
    if (!href2.endsWith('sasa-games.web.app/mini/tug/')) errs.push(`沒寫題目的週，分享網址應該是拔河首頁：${href2}`);
    await ctx.close();
  }

  // ───────── 五、隊長不會被螢幕邊切到 ─────────
  // 隊長的圖都有深色外框線，被切到的話畫布最左或最右那兩行像素一定會出現深色；背景（天空、山、雲）都是淺色。
  // 要查哪幾週：topics.json 裡每一組沒查過的隊長搭配各查一週（以後加新題目、換新隊長，這裡自己會跟著查）
  const { monday, WEEK_RE } = require('./make_tug_pages.cjs');
  const topics = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'tug', 'topics.json'), 'utf8'));
  const pairs = new Set();
  const WEEKS = Object.keys(topics).filter((k) => WEEK_RE.test(k)).sort().filter((k) => {
    const id = `${topics[k].a.cap}/${topics[k].b.cap}`;
    return pairs.has(id) ? false : !!pairs.add(id);
  });
  for (const week of run(5) ? WEEKS : []) {
    const noon = new Date(monday(week).getTime() + (36 * 3600 + 180) * 1000); // 那一週的星期二 12:03（台北）
    for (const [w, h] of [[360, 640], [430, 932]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
      const p = await ctx.newPage(); watch(p, `[隊長 ${week} ${w}x${h}]`);
      await p.clock.install({ time: noon });
      await p.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* 存不了就算了 */ } }, [`sasa-tug-${week}`, JSON.stringify({ side: 'a', county: '', pulls: 0, ok: 0 })]);
      await p.goto(PAGE + '=solo', { waitUntil: 'networkidle' });
      await p.waitForFunction(() => window.__tug);
      for (const [pos, name] of [[-1, '左邊大贏'], [0, '平手'], [1, '右邊大贏']]) {
        // 把繩子釘在指定位置（換成一個不會動的假彈簧），等圖載完、畫幾格
        await p.evaluate((v) => { window.__tug.pos = { value: v, target: v, velocity: 0, step: () => v, kick() { }, settled: () => true }; }, pos);
        await p.clock.runFor(600);
        const dark = await p.evaluate(() => {
          const cv = document.getElementById('cv'), W = cv.clientWidth, H = cv.clientHeight, k = cv.width / W;
          const laneH = Math.max(40, Math.min(60, H * 0.24)), gy = H - laneH, size = Math.max(64, Math.min(130, W * 0.3, gy * 0.72));
          const y0 = Math.max(0, Math.floor((gy - size * 1.15) * k)), y1 = Math.floor((gy - 6) * k), n = Math.max(2, Math.round(2 * k));
          const count = (x0) => {
            const d = cv.getContext('2d').getImageData(x0, y0, n, y1 - y0).data; let c = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128 && d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < 80) c++;
            return c;
          };
          return { 左: count(0), 右: count(cv.width - n) };
        });
        if (dark.左 || dark.右) errs.push(`${week} ${w}x${h} ${name}：隊長被螢幕邊切到（最左兩行深色像素 ${dark.左}、最右 ${dark.右}）`);
        if (pos === 0 || w === 430) await p.screenshot({ path: `${out}/C_${week}_${w}_${pos}.png`, clip: { x: 0, y: 120, width: w, height: Math.min(h - 120, 560) } });
      }
      await ctx.close();
    }
  }

  if (run(5)) { if (!WEEKS.length) errs.push('topics.json 裡找不到任何一週可以查隊長站位'); console.log(JSON.stringify({ 隊長站位查了: WEEKS })); }
  console.log('錯誤', errs.length ? errs : '無');
  await b.close();
  if (errs.length) process.exit(1);
})();
