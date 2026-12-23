// 收衣服檢定自動試玩：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/laundry_playtest.cjs [快手|慢手|亂點] [輸出資料夾]
//   ONLY=2,3 node mini/tests/laundry_playtest.cjs   只跑其中幾段（七段的內容見 quiz_suite.cjs）
// 快手：每 0.26 秒點一件還掛著的衣服；慢手：每 0.9 秒才點一下；亂點：點得很快，但常常點歪。
const { runQuizSuite } = require('./quiz_suite.cjs');
const mode = process.argv[2] || '快手';
const out = process.argv[3] || '/tmp/laundry_shots';

// 三個下午的假成績，湊出指定的平均分數
const fake = (a, b, c, extra = {}) => [a, b, c].map((score, i) => ({
  score, dry: Math.round(score / 10), total: [9, 13, 11][i], beatRain: score >= 95, time: score >= 95 ? 6 : 9, ...extra,
}));
const sets = {
  s: fake(100, 97, 91),
  a: fake(96, 81, 72),
  b: fake(100, 70, 55, { tookAloha: true, uniWet: true }),
  c: fake(70, 44, 30),
  d: fake(40, 22, 12),
};

// 把三個下午真的點完（衣服的位置從遊戲狀態讀，照畫面縮放換算成螢幕座標）
async function play(p, mode, out) {
  const delay = mode === '快手' ? 260 : mode === '慢手' ? 900 : 150;
  for (let r = 0; r < 3; r++) {
    await p.waitForSelector('#scr-round:not([hidden])');
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/${r + 1}_intro.png` });
    await p.click('#btn-go');
    let shot = false;
    for (let k = 0; k < 120; k++) {
      const st = await p.evaluate(() => {
        const G = window.__laundry;
        const s = Math.min(innerWidth / 400, innerHeight / 720), ox = (innerWidth - 400 * s) / 2, oy = (innerHeight - 720 * s) / 2;
        const it = G.items.filter((x) => x.state === 'hang' && !x.neighbor)[0]; // 隔壁阿伯的花襯衫不收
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
}

// oldHtml：以前上線過的 index.html，用來驗「舊頁面配新程式」。
//   d45d4d5＝最早那一版（沒有分享列、戰帖、下一件，新程式要自己補）；c595fb4＝搬到共用流程前的最後一版（還連 laundry.css）
runQuizSuite({ id: 'laundry', hook: '__laundry', mode, out, play, sets, oldHtml: ['d45d4d5', 'c595fb4', 'cbfe4e2'] }).catch((e) => { console.error(e); process.exit(1); });
