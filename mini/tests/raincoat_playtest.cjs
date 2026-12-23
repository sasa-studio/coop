// 紅燈穿雨衣檢定自動試玩：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/raincoat_playtest.cjs [快手|新手|亂點] [輸出資料夾]
//   ONLY=2,3 node mini/tests/raincoat_playtest.cjs   只跑其中幾段（七段的內容見 quiz_suite.cjs）
// 快手：每步馬上照做、套頭抓準；新手：每下停 0.5 秒、套頭看到才點；亂點：亂點畫面、按住常放太早。
const { runQuizSuite } = require('./quiz_suite.cjs');
const mode = process.argv[2] || '快手';
const out = process.argv[3] || '/tmp/raincoat_shots';

// 三個晚上的假成績：[分數, 有沒有在綠燈前穿好, 穿好＝紅燈還剩幾秒／沒穿好＝還差幾步, 套歪幾次]
const fake = (...rows) => rows.map(([score, done, x, misses = 0]) => (done
  ? { done: true, left: 0, dry: score, spare: x, misses, score }
  : { done: false, left: x, dry: score + 10, spare: 0, misses, score }));
const sets = {
  s: fake([97, true, 33], [93, true, 19], [88, true, 6]),
  a: fake([92, true, 27], [84, true, 11, 2], [71, true, 2]),
  b: fake([88, true, 21], [70, true, 4], [49, false, 3, 2]),
  c: fake([75, true, 9], [48, false, 2], [30, false, 5, 3]),
  d: fake([45, false, 1], [28, false, 4], [12, false, 8, 4]),
};

// 把三個晚上真的玩完（畫面座標用遊戲的 400×720 世界座標換算）
async function play(p, mode, out) {
  const pt = (wx, wy) => p.evaluate(([x, y]) => {
    const s = Math.min(innerWidth / 400, innerHeight / 720), ox = (innerWidth - 400 * s) / 2, oy = (innerHeight - 720 * s) / 2;
    return { x: ox + x * s, y: oy + y * s };
  }, [wx, wy]);
  const gap = mode === '快手' ? 90 : mode === '新手' ? 480 : 120;
  for (let r = 0; r < 3; r++) {
    await p.waitForSelector('#scr-round:not([hidden])');
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/${r + 1}_intro.png` });
    await p.click('#btn-go');
    let shots = 0;
    for (let k = 0; k < 400; k++) {
      const st = await p.evaluate(() => { const G = window.__raincoat; const c = G.scene === 'play' && !G.endT ? G.cur() : null; return { scene: G.scene, end: G.endT, k: c && c.k, aim: G.scene === 'play' ? G.aim() : 0, last: G.lastAlt, t: G.t }; });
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
}

// oldHtml：以前上線過的 index.html，用來驗「舊頁面配新程式」。
//   d9c32eb＝最早那一版（共用分享流程上線前，新程式要自己補分享列那些區塊）；c595fb4＝版本號改用內容雜湊前的最後一版
runQuizSuite({ id: 'raincoat', hook: '__raincoat', mode, out, play, sets, oldHtml: ['d9c32eb', 'c595fb4', 'cbfe4e2'] }).catch((e) => { console.error(e); process.exit(1); });
