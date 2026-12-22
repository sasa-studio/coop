// 桌寵動作連續截圖：用假時鐘一格一格推進，排成一張總表（看動作連不連、有沒有穿幫）
// 用法：先在 coop 根目錄開 python3 -m http.server 8765，再 node desk/tests/film.cjs <情境> [app|phone]
// 總表存到系統暫存資料夾的 desk_film_<情境>.jpg
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const name = process.argv[2] || 'enter', app = process.argv[3] === 'app', phone = process.argv[3] === 'phone';
const SC = {
  enter: { pre: 0, shots: 14, every: 100 },
  pat: { pre: 4500, do: async (p) => tapAt(p, 0.2), shots: 14, every: 110 },
  poke: { pre: 4500, do: async (p) => tapAt(p, 0.75), shots: 12, every: 110 },
  angry: { pre: 4500, do: async (p) => { for (let i = 0; i < 5; i++) { await tapAt(p, 0.7); await p.clock.runFor(120); } }, shots: 14, every: 130 },
  celebrate: { pre: 4500, friends: 5, do: async (p) => p.evaluate(() => { const d = window.__desk; d.startPause(); }), mid: 900, do2: async (p) => p.evaluate(() => window.__desk.finish()), shots: 21, every: 130 },
  focus: { pre: 4500, do: async (p) => p.evaluate(() => window.__desk.startPause()), shots: 14, every: 130 },
  carry: { pre: 4500, friends: 3, do: async (p) => {
    const r = await rect(p); const x = r.x + r.w / 2, y = r.y + r.h * 0.35;
    await p.mouse.move(x, y); await p.mouse.down();
    const path = [[30, -40], [90, -90], [150, -110], [190, -80], [150, -100], [60, -120], [-60, -100], [-150, -70], [-150, -70], [-150, -70]];
    p.__path = path.map(([dx, dy]) => [x + dx, y + dy]);
  }, step: async (p, i) => { const q = p.__path[i]; if (q) await p.mouse.move(q[0], q[1], { steps: 3 }); else if (i === p.__path.length) await p.mouse.up(); }, shots: 24, every: 110 },
  sleep: { pre: 4500, do: async (p) => p.evaluate(() => window.__desk.nap()), shots: 10, every: 400 },
  wave: { pre: 4500, do: async (p) => p.evaluate(() => { window.__desk.fidget('wave'); }), shots: 12, every: 90 },
  hop2: { pre: 4500, do: async (p) => p.evaluate(() => { window.__desk.fidget('hop2'); }), shots: 12, every: 80 },
  friend: { pre: 4500, friends: 9, do: async (p) => { const b = await p.locator('.friend').nth(2).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }, shots: 10, every: 130 },
};
async function rect(p) { return p.evaluate(() => { const r = document.querySelector('#sasa .actor-body img:not([hidden])').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }); }
async function tapAt(p, fy) { const r = await rect(p); await p.mouse.click(r.x + r.w / 2, r.y + r.h * fy); }
(async () => {
  const sc = SC[name]; if (!sc) throw new Error('沒有這個情境');
  const b = await chromium.launch();
  const vp = app ? { width: 440, height: 360 } : phone ? { width: 390, height: 844 } : { width: 600, height: 420 };
  const c = await b.newContext({ viewport: vp, deviceScaleFactor: 1 });
  if (app) await c.addInitScript(() => { window.sasaApp = { getWeather: () => 'clear', onWeather: () => {}, unlockAchievement: () => {}, setHit: () => {}, showMenu: () => {}, dragStart: () => {}, dragMove: () => {}, dragEnd: () => {} }; });
  if (sc.friends) await c.addInitScript((n) => { const ids = ['mimi', 'hulu', 'guadi', 'shaishai', 'gaga', 'shishi', 'dangdang', 'lili', 'mianmian'].slice(0, n); localStorage.setItem('sasa-desk-v1', JSON.stringify({ sand: 30, unlocked: ids, met: true })); }, sc.friends);
  else if (name !== 'enter') await c.addInitScript(() => { if (!localStorage.getItem('sasa-desk-v1')) localStorage.setItem('sasa-desk-v1', JSON.stringify({ met: true })); });
  await c.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: { current: { temperature_2m: 22, weather_code: 2, is_day: 1 } } }));
  const p = await c.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-12-22T10:00:00+08:00') });
  await p.goto('http://localhost:8765/desk/');
  if (app) await p.addStyleTag({ content: 'html{background:linear-gradient(135deg,#2a5298,#6dd5ed) !important}' });
  await p.waitForFunction(() => [...document.querySelectorAll('.actor-body img')].every((i) => i.complete));
  if (sc.pre) await p.clock.runFor(sc.pre);
  if (sc.do) await sc.do(p);
  if (sc.mid) await p.clock.runFor(sc.mid);
  if (sc.do2) await sc.do2(p);
  const dir = `${require('os').tmpdir()}/desk_film_${name}${app ? '_app' : phone ? '_phone' : ''}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const clip = app ? undefined : phone ? { x: 0, y: 60, width: 390, height: 330 } : { x: 20, y: 60, width: 560, height: 350 };
  for (let i = 0; i < sc.shots; i++) {
    if (sc.step) await sc.step(p, i);
    await p.screenshot({ path: `${dir}/${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80, clip });
    await p.clock.runFor(sc.every);
  }
  console.log(name, 'frames', sc.shots, 'errors', errs.length ? errs : 'none', await p.evaluate(() => JSON.stringify({ base: __desk.sasa.base, acting: __desk.acting, b: __desk.bubble().text })));
  await b.close();
  // 排成總表
  execFileSync('python3', ['-c', `
from PIL import Image, ImageDraw
import glob, sys
fs = sorted(glob.glob('${dir}/*.jpg')); ims = [Image.open(f) for f in fs]
cols = 7; w, h = ims[0].size; s = ${app ? 0.62 : phone ? 0.7 : 0.5}
tw, th = int(w * s), int(h * s); rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw, rows * th), 'white'); d = ImageDraw.Draw(sheet)
for i, im in enumerate(ims):
    sheet.paste(im.resize((tw, th), Image.LANCZOS), ((i % cols) * tw, (i // cols) * th)); d.text(((i % cols) * tw + 4, (i // cols) * th + 2), str(i), fill=(255, 0, 0))
sheet.save('${dir}.jpg', quality=86); print('${dir}.jpg', sheet.size)
`], { stdio: 'inherit' });
})();
