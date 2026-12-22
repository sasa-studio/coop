const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [name, w, h, app] of [['web_pc', 1280, 900, false], ['web_phone', 390, 844, false], ['app', 440, 360, true]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: app ? 2 : 1 });
    if (app) await c.addInitScript(() => { window.sasaApp = { getWeather: () => 'clear', onWeather: () => {}, unlockAchievement: () => {}, setHit: (v) => { (window.__hits ||= []).push(v); }, showMenu: () => {}, dragStart: () => {}, dragMove: () => {}, dragEnd: () => {} }; });
    await c.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: { current: { temperature_2m: 22, weather_code: 2, is_day: 1 } } }));
    const p = await c.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
    p.on('requestfailed', (r) => errs.push('failed: ' + r.url()));
    p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    await p.goto('http://localhost:8765/desk/');
    if (app) await p.addStyleTag({ content: 'html{background:linear-gradient(135deg,#2a5298,#6dd5ed) !important}' });
    await p.waitForTimeout(350); await p.screenshot({ path: `shots/${name}_0.png` });
    await p.waitForTimeout(1600); await p.screenshot({ path: `shots/${name}_1.png` });
    await p.waitForTimeout(3000); await p.screenshot({ path: `shots/${name}_2.png`, fullPage: !app });
    console.log(name, 'errors:', errs.length ? errs : 'none', await p.evaluate(() => JSON.stringify({ base: __desk.sasa.base, acting: __desk.acting, bubble: __desk.bubble() })));
    await c.close();
  }
  await b.close();
})();
