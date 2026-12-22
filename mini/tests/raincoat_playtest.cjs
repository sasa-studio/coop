// 紅燈穿雨衣檢定自動試玩：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/raincoat_playtest.cjs [快手|新手|亂點] [輸出資料夾]
// 快手：每步馬上照做、套頭抓準；新手：每下停 0.5 秒、套頭看到才點；亂點：亂點畫面、按住常放太早。
// 檢查：三晚都能結束、結果卡有出來、沒有 console 錯誤，並印出每晚成績。
const { chromium } = require('playwright');
const mode = process.argv[2] || '快手';
const out = process.argv[3] || '/tmp/raincoat_shots';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_PROXY|Failed to fetch/.test(m.text())) errs.push(m.text()); });
  await p.goto('http://localhost:8765/mini/raincoat/');
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/0_title.png` });
  await p.click('#btn-start');
  const pt = (wx, wy) => p.evaluate(([x, y]) => {
    const s = Math.min(innerWidth / 400, innerHeight / 720), ox = (innerWidth - 400 * s) / 2, oy = (innerHeight - 720 * s) / 2;
    return { x: ox + x * s, y: oy + y * s };
  }, [wx, wy]);
  const gap = mode === '快手' ? 90 : mode === '新手' ? 480 : 120;
  for (let r = 0; r < 3; r++) {
    await p.waitForSelector('#scr-round:not([hidden])');
    await p.screenshot({ path: `${out}/${r + 1}_intro.png` });
    await p.click('#btn-go');
    let shots = 0;
    for (let k = 0; k < 400; k++) {
      const st = await p.evaluate(() => { const G = window.__raincoat; const c = G.scene === 'play' && !G.endT ? G.cur() : null; return { scene: G.scene, end: G.endT, k: c && c.k, aim: G.scene === 'play' ? G.aim() : 0, last: G.lastAlt, step: G.step, t: G.t }; });
      if (st.scene !== 'play' || st.end) break;
      if (shots < 2 && st.t > 1.5 + shots * 3) { await p.screenshot({ path: `${out}/${r + 1}_play${shots}.png` }); shots++; }
      const btn = await pt(200, 615);
      if (mode === '亂點' && Math.random() < 0.35) { const q = await pt(Math.random() * 400, 480 + Math.random() * 220); await p.mouse.click(q.x, q.y); await p.waitForTimeout(gap); continue; }
      if (st.k === 'alt') { const q = await pt(st.last === 'L' ? 300 : 100, 615); await p.mouse.click(q.x, q.y); }
      else if (st.k === 'hold') { await p.mouse.move(btn.x, btn.y); await p.mouse.down(); await p.waitForTimeout(mode === '亂點' ? 400 : 1000); await p.mouse.up(); }
      else if (st.k === 'aim') {
        const tol = mode === '快手' ? 0.08 : mode === '新手' ? 0.15 : 1;
        if (Math.abs(st.aim) < tol) await p.mouse.click(btn.x, btn.y);
        else { await p.waitForTimeout(16); continue; }
      } else await p.mouse.click(btn.x, btn.y);
      await p.waitForTimeout(gap);
    }
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${r + 1}_end.png` });
  }
  await p.waitForSelector('#scr-result:not([hidden])', { timeout: 15000 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/9_result.png`, fullPage: true });
  const res = await p.evaluate(() => window.__raincoat.results);
  const img = await p.evaluate(() => document.getElementById('res-img').src.length);
  console.log(mode, JSON.stringify(res));
  console.log('結果卡大小', img, '錯誤', errs.length ? errs : '無');
  await b.close();
  if (errs.length || res.length !== 3 || img < 10000) process.exit(1);
})();
