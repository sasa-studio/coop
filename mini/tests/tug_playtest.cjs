// 拔河自動試玩（假資料 ?mock，假後端照真規則擋）：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/tug_playtest.cjs [輸出資料夾]
// 模擬：搗蛋（不選縣市就想選邊）、抓拍的人、狂點的人、亂按的人、把力氣用光的人、重新整理。
// 檢查：無 console 錯誤、抓拍出力遠大於狂點／亂按、假後端沒有擋到正常玩家（不超速、不超量）、戰報卡出得來。
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp/tug_shots';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/mini/tug/?mock');
  await p.waitForSelector('#sh-join:not([hidden])');
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/1_join.png` });
  await p.click('#j-a');
  if (await p.isHidden('#sh-join')) errs.push('沒選縣市也能選邊');
  await p.selectOption('#j-county', 'tnn');
  await p.click('#j-a');
  await p.waitForSelector('#sh-join', { state: 'hidden' });
  const power = () => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sasa-tug-')))).pulls);
  const stam = () => p.evaluate(() => window.__tug.rhythm().stamina);
  // 在頁面裡排好時間點按（比從外面一下一下送準）。mode：beat＝每拍都抓準、spam＝每 80ms 一下、random＝0.3～1 秒亂按
  const tapMany = (mode, n) => p.evaluate(([mode, n]) => new Promise((done) => {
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
  const kinds = [];
  await p.exposeFunction('noteKind', (k) => kinds.push(k));
  await p.evaluate(() => { const S = window.__tug; let last = null; setInterval(() => { if (S.judge && S.judge !== last) { last = S.judge; window.noteKind(S.judge.kind); } }, 20); });

  let p0 = await power(); await tapMany('beat', 12); const pBeat = (await power()) - p0;
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/2_beat.png` });
  p0 = await power(); await tapMany('spam', 40); const pSpam = (await power()) - p0;
  await p.screenshot({ path: `${out}/3_spam.png` });
  p0 = await power(); await tapMany('random', 12); const pRand = (await power()) - p0;
  console.log(JSON.stringify({ 抓拍12下: pBeat.toFixed(1), 狂點40下: pSpam.toFixed(1), 亂按12下: pRand.toFixed(1), 判定: kinds.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {}) }));
  if (pBeat < 25) errs.push(`抓拍 12 下只出力 ${pBeat}`);
  if (pSpam > 3) errs.push(`狂點 40 下竟然出力 ${pSpam}`);
  if (pRand > pBeat * 0.6) errs.push(`亂按（${pRand}）跟抓拍（${pBeat}）差不多`);
  // 等送出：假後端照規則擋，正常玩家不應該被擋
  await p.waitForTimeout(5000);
  const st = await p.evaluate(() => ({ pend: window.__tug.pendTotal(), pos: window.__tug.pos.value }));
  // 把力氣用光：剩下的全部抓拍按掉，之後再按要顯示沒力了、出力不再增加
  const left = await stam();
  await tapMany('beat', left + 3);
  const afterTired = await power(); await tapMany('beat', 3);
  if ((await power()) !== afterTired) errs.push('沒力了還能出力');
  if ((await stam()) !== 0) errs.push('力氣沒有用完');
  await p.waitForTimeout(200);
  const stText = await p.textContent('#st-num');
  if (!stText.includes('救兵') || !(await p.textContent('#btn-pull')).includes('沒力了')) errs.push('力氣條沒顯示用完');
  await p.screenshot({ path: `${out}/4_tired.png` });
  // 送完全部（一次最多 30、每 2.2 秒一次），假後端不能擋到
  for (let i = 0; i < 40 && (await p.evaluate(() => window.__tug.pendTotal())) >= 1; i++) await p.waitForTimeout(1000);
  const denied = await p.evaluate(() => window.__tugMock.denied);
  if (denied) errs.push(`正常玩家被規則擋了 ${denied} 次`);
  await p.click('#btn-map'); await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/5_map.png` });
  await p.click('#sh-map [data-close]');
  await p.click('#btn-card'); await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/6_card.png`, fullPage: true });
  const cardLen = await p.evaluate(() => document.getElementById('c-img').src.length);
  // 重新整理：隊伍留著、這回合力氣不會回滿
  await p.reload(); await p.waitForTimeout(1500);
  if (await p.isVisible('#sh-join')) errs.push('重新整理後又要選邊');
  const st2 = await stam();
  if (st2 !== 0) errs.push(`重新整理後力氣回到 ${st2}`);
  console.log(JSON.stringify({ ...st, denied, 力氣用完後重新整理: st2, cardLen }));
  console.log('錯誤', errs.length ? errs : '無');
  await b.close();
  if (errs.length || cardLen < 10000) process.exit(1);
})();
