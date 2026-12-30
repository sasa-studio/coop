// 分享預覽圖 friends/og.jpg：全員排排站。coop 根目錄開 python3 -m http.server 8765 後跑 node friends/tests/make_og.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined });
  const p = await (await b.newContext({ viewport: { width: 1200, height: 630 }, ignoreHTTPSErrors: true })).newPage();
  await p.goto(`http://localhost:${process.env.PORT || 8765}/friends/`); await p.waitForSelector('#line a[aria-current]');
  await p.evaluate(async () => {
    const { members } = await (await fetch('members.json')).json();
    // 高的排後面中間、矮的排前面
    const tall = [...members].sort((a, b) => b.scale - a.scale), back = tall.slice(0, Math.floor(members.length / 2)), front = tall.slice(back.length);
    const mid = (l) => l.reduce((o, m, i) => (i % 2 ? [...o, m] : [m, ...o]), []);
    const row = (l, h, y) => `<div style="position:absolute;left:0;right:0;bottom:${y}px;display:flex;justify-content:center;align-items:flex-end;gap:${Math.max(-30, 26 - l.length * 4)}px">${l.map((m) => `<img src="art/${m.id}/normal.webp" style="height:${h * m.scale}px;margin:0 ${-h * m.scale * .09}px ${m.sink ? -h * m.scale * .05 : 0}px">`).join('')}</div>`;
    document.body.innerHTML = `<div style="position:relative;width:1200px;height:630px;overflow:hidden;background:#ffcf4a">
      <div style="position:absolute;top:34px;left:0;right:0;text-align:center;font-size:84px;line-height:1.1;letter-spacing:.03em">沙沙與朋友們</div>
      ${row(mid(back), 232, 170)}
      <div style="position:absolute;left:-10%;right:-10%;bottom:0;height:186px;background:#eba92c;border-radius:50% 50% 0 0/40% 40% 0 0"></div>
      ${row(mid(front), 236, 22)}</div>`;
    await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode()));
  });
  await p.waitForTimeout(500); await p.screenshot({ path: `${__dirname}/../og.jpg`, type: 'jpeg', quality: 88 }); await b.close();
})();
