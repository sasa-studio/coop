// 拍預告與商店截圖：用假的時鐘一格一格走，畫面永遠順，跟電腦快慢無關。電腦代打，畫面都是遊戲真的在跑。
// 找鏡頭：node return/tools/film.cjs scan <大王> [種子]            → 印出精彩時刻（秒、收幾顆、關卡）
// 拍一段：node return/tools/film.cjs shoot <大王> <種子> <開始秒> <長度秒> <輸出資料夾> [魔杖]  → 每格一張 jpg＋聲音紀錄 fx.json
// 拍一張：node return/tools/film.cjs still <大王> <種子> <秒> <輸出.png> [魔杖]
const L = require('../tests/lib.cjs'), fs = L.fs, path = require('path');
const EVAL = fs.readFileSync(path.join(__dirname, '../tests/playtest.cjs'), 'utf8').match(/const s = await p\.evaluate\((\(\) => \{.*\})\);\n/)[1].replace('q.age > 0.2', `q.age > ${process.env.AGE || 0.7}`); // 等彈幕散開再圈，畫面才好看
const [, , job, lv, seed0, ...rest] = process.argv, seed = +(seed0 || 1), W = +(process.env.W || 1920), H = +(process.env.H || 1080), LANG = process.env.LANGS || 'zh-TW';
const CLIP = process.env.CLIP && (([x, y, width, height]) => ({ x, y, width, height }))(process.env.CLIP.split(',').map(Number)); // 只拍一塊：W=2560 H=1440 CLIP=330,190,1920,1080 等於鏡頭拉近
const clock = (sd) => { // 假時鐘
  let now = 1000, id = 1, raf = [], tm = []; let s = sd * 7919 + 1; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  window.__real = { set: window.setTimeout.bind(window) }; performance.now = () => now; Date.now = () => 1.8e12 + now;
  window.requestAnimationFrame = (f) => { raf.push(f); return id++; }; window.setTimeout = (f, d = 0) => { tm.push([now + d, f, ++id]); return id; }; window.clearTimeout = (q) => { tm = tm.filter((t) => t[2] !== q); };
  window.__tick = (dt) => { now += dt; const due = tm.filter((t) => t[0] <= now); tm = tm.filter((t) => t[0] > now); for (const t of due) t[1](); const r = raf; raf = []; for (const f of r) f(now); };
};
const driver = (src) => { // 電腦代打：每格推進一次，畫圈花的時間跟人差不多
  const look = eval(src), cv = document.querySelector('#cv'), F = (window.__film = { t: 0, log: [], fx: [], safe: true }); let path = null, i = 0, wait = 0, n = 0;
  const fire = (k, [x, y]) => cv.dispatchEvent(new PointerEvent(k, { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const along = (P, m) => { const o = []; for (let k = 0; k <= m; k++) { const u = (k / m) * (P.length - 1), j = Math.min(P.length - 2, Math.floor(u)), f = u - j; o.push([P[j][0] + (P[j + 1][0] - P[j][0]) * f, P[j][1] + (P[j + 1][1] - P[j][1]) * f]); } return o; };
  F.step = (dt = 1000 / 60) => {
    const g = __r.G; if (F.safe && g.hero && !g.over) g.hero.hp = g.hero.max;
    if (path) { if (i < path.length) fire('pointermove', path[i++]); else if (!path.beat || g.onBeat() || i++ > path.length + 200) { fire('pointerup', path.at(-1)); path = null; wait = 14; } }
    else if (wait-- <= 0) { if (__r.mode === 'pick') { document.querySelector('#cards .card')?.click(); wait = 30; } else if (__r.mode === 'play') { const s = look(); let P = null;
      if (s.echo) P = along(s.echo.P, 26); else if (s.jug) P = along([s.jug[0], s.jug[1]].map((q, k, a) => (k ? [a[0][0] + (q[0] - a[0][0]) * 0.7, a[0][1] + (q[1] - a[0][1]) * 0.7] : [a[0][0] + (a[1][0] - a[0][0]) * 0.15, a[0][1] + (a[1][1] - a[0][1]) * 0.15])), 14);
      else if (s.c) { n++; const a0 = 0.8 + n, r = s.c[2] * 1.04; P = Array.from({ length: 27 }, (_, k) => { const u = k / 26, a = a0 + s.d * u * 6.4, w = 1 + Math.sin(u * 9 + n) * 0.025; return [s.c[0] + Math.cos(a) * r * w, s.c[1] + Math.sin(a) * r * w * 0.96]; }); P.beat = s.beat; }
      if (P) { P = Object.assign(P.map(([x, y]) => [Math.max(3, Math.min(innerWidth - 3, x)), Math.max(3, Math.min(innerHeight - 3, y))]), { beat: P.beat }); fire('pointerdown', P[0]); path = P; i = 1; } } }
    F.t += dt / 1000; __tick(dt);
  };
};
(async () => {
  const { srv, base } = await L.serve(), b = await L.launch(), ctx = await b.newContext({ viewport: { width: W, height: H }, locale: LANG }), p = await ctx.newPage(); p.on('pageerror', (e) => console.error('錯誤', e.message)); await L.fonts(p);
  const wand = job === 'scan' ? '' : rest[job === 'still' ? 2 : 3] || ''; await p.addInitScript((w) => { localStorage.setItem('sasa-return-v1', JSON.stringify({ wins: 9, runs: 20, shake: true, ach: Array.from({ length: 24 }, (_, i) => `f${i + 1}`), wandAt: 99, wand: w, stars: Object.fromEntries('whale fox walrus owl bat hippo penguin tanuki bear peacock tiger dragon'.split(' ').map((k) => [k, 7])), trials: {} })); localStorage.setItem('sasa-return-sound', '0'); }, wand);
  await p.goto(base.replace('?test', `?test&film`)); await p.waitForSelector('body[data-ready]'); await p.evaluate(([l]) => __r.need(l), [lv]); await p.evaluate(() => document.fonts.ready); await p.addStyleTag({ content: '#say, #fo, #pause-b, #b-pause, #hud button, #toast { display: none !important; }' }); await p.evaluate(clock, seed);
  await p.evaluate(driver, EVAL); await p.evaluate(([l, sd]) => { const d = __r.D; window.__seed = sd; return __r.start(0, l, false); }, [lv, seed]);
  const quick = (t) => p.evaluate((t) => { const R = __r.R, f = R.frame; R.frame = () => {}; while (__film.t < t && __r.G.over !== 'win') { __film.step(); } R.frame = f; return __film.t; }, t);
  if (job === 'scan') { // 沒被打到、收得多、大爆擊多的時段排前面
    const len = +(rest[0] || 3); await p.evaluate(() => { window.__E = []; window.__fxlog = { push: ([k, i]) => { if (/^(capture|bighit|ouch|smash|reverse|pour|rainbow|both|encore|splash|boomfw|sing|ontime)$/.test(k)) __E.push([__film.t, k, i || 1, __r.G.st.id + (__r.G.st.phase ?? '')]); } }; });
    for (let t = 20; t <= 400; t += 20) if ((await quick(t)) < t) break;
    const E = await p.evaluate(() => __E), out = []; for (let t = 5; t < 400; t += 0.4) { const w = E.filter((e) => e[0] >= t && e[0] < t + len); if (!w.length || w.some((e) => e[1] === 'ouch') || !w.some((e) => e[3].startsWith('boss'))) continue; out.push([t, w.reduce((a, e) => a + (e[1] === 'capture' ? Math.min(30, e[2]) : e[1] === 'hit' ? 0 : 14), 0), w.map((e) => `${(e[0] - t).toFixed(1)}${e[1]}${e[2] > 1 ? e[2] : ''}`).join(' ')]); }
    out.sort((a, z) => z[1] - a[1]); const pick = []; for (const o of out) if (pick.length < 4 && !pick.some((q) => Math.abs(q[0] - o[0]) < len)) pick.push(o); for (const o of pick) console.log(lv, seed, o[0].toFixed(1), o[1], o[2].slice(0, 170)); }
  else { const at = +rest[0]; await quick(at - 3.5); for (let k = 0; k < 210; k++) await p.evaluate(() => __film.step());
    if (job === 'still') { await p.waitForTimeout(700); await p.screenshot({ path: rest[1] }); console.log(rest[1]); }
    else { const len = +rest[1], out = rest[2], n = Math.round(len * 60); fs.mkdirSync(out, { recursive: true }); await p.evaluate(() => { __film.safe = false; window.__fx = []; window.__t0 = __film.t; window.__fxlog = { push: ([k, i]) => __fx.push([+(__film.t - __t0).toFixed(3), k, i]) }; }); for (let k = 0; k < n; k++) { await p.evaluate(() => __film.step()); await p.screenshot({ path: `${out}/${String(k).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93, ...(CLIP ? { clip: CLIP } : {}) }); } fs.writeFileSync(`${out}/fx.json`, JSON.stringify(await p.evaluate(() => __fx))); console.log(out, n, '格'); } }
  await b.close(); srv.close();
})();
