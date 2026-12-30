// 遊戲計數測試：node js/tests/play_count_test.cjs。雲端用假回應，不會真的寫入。
// 查四件事：每款打開記得到進站；還在標題時不可以記成開始玩；真的開始才記一次；自己人不記。
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..');
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', json: 'application/json', glb: 'model/gltf-binary', woff2: 'font/woff2', mp3: 'audio/mpeg' };
const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); s.end(e ? '' : b); }); });
let bad = 0; const ok = (c, t) => { console.log((c ? '通過 ' : '失敗 ') + t); if (!c) bad++; };
// 代號: [網址, 依序要按的按鈕（跟玩家按的一樣）]
const GAMES = {
  sand: ['', ['#btn-start']],
  baba: ['baba/', ['#btn-start']],
  bakery: ['bakery/', ['#btn-local', 'KEY:Space', '#btn-start']],
  fight: ['fight/', ['#go', '#howto-go']],
  match3: ['match3/', ['#hPlay', '[data-a=next], [data-a=go]']],
  moba: ['moba/', ['#m-solo', '#pick-go']],
  rts: ['rts/', ['#m-skirm', '#su-go']],
  survive: ['survive/', ['[data-act=prep]', '[data-skip]', '[data-act=start]']],
  typhoon: ['typhoon/', ['#btn-start']],
  desk: ['desk/', ['#btn-go']],
};
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const base = `http://localhost:${srv.address().port}/`, only = process.argv[2];
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async () => {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 720 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140' }), hits = [];
    await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    await ctx.route((u) => u.hostname !== 'localhost', (r) => {
      const u = r.request().url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const m = u.match(/mini\/plays\/([a-z0-9]+)\//); if (m && r.request().method() === 'PUT') hits.push(m[1]);
      if (/identitytoolkit/.test(u)) return r.fulfill({ headers: h, json: { idToken: 't', localId: 'u', refreshToken: 'r', expiresIn: '3600' } });
      if (/securetoken/.test(u)) return r.fulfill({ headers: h, json: { id_token: 't', user_id: 'u', refresh_token: 'r', expires_in: '3600' } });
      if (/firebasedatabase/.test(u)) return r.fulfill({ headers: h, json: 1 });
      return r.abort();
    });
    return { ctx, hits, p: await ctx.newPage() };
  };
  const play = async (p, steps) => {
    for (const s of steps) {
      if (s.startsWith('KEY:')) { await p.waitForTimeout(800); await p.keyboard.press(s.slice(4)); continue; }
      const b = p.locator(s).locator('visible=true').first();
      await b.waitFor({ timeout: 60000 }); await p.waitForTimeout(800); await b.click({ timeout: 60000, force: true });
    }
  };
  const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise((r) => setTimeout(r, 200)); } return f(); };
  const one = async ([k, [u, steps]]) => {
    const a = await open(), n = (c) => a.hits.filter((x) => x === c).length;
    try {
      await a.p.goto(base + u); await until(() => n(k + 'v'), 20000); await a.p.waitForTimeout(3500);
      ok(n(k + 'v') === 1, `${k} 打開記一次`); ok(n(k) === 0, `${k} 停在標題不算開始`);
      await play(a.p, steps); await until(() => n(k), 60000); ok(n(k) === 1, `${k} 開始玩記一次`);
      await a.p.waitForTimeout(2500); ok(n(k) === 1 && n(k + 'v') === 1, `${k} 不重複記`);
    } catch (e) { ok(false, `${k} ${e.message.split('\n')[0]}`); }
    if (n(k) !== 1 && process.env.OUT) await a.p.screenshot({ path: `${process.env.OUT}/${k}.png` }).catch(() => {});
    await a.ctx.close();
  };
  // 三款一起跑，比較快
  const todo = Object.entries(GAMES).filter(([k]) => !only || only === k);
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()); }));
  if (!only) {
    const s = await open(); await s.p.goto(base + 'desk/?staff=1'); await play(s.p, ['#btn-go']); await s.p.waitForTimeout(3000);
    ok(!s.hits.length, '自己人不記');
  }
  await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
