// 拔河「真實連線路徑」測試：不用 ?mock，把 Firebase（匿名登入＋資料庫）換成這支測試裡的假伺服器，
// 假伺服器照 firebase/database.rules.json 的 mini/tug 規則檢查每一筆寫入（週、回合、1.8 秒限速、選邊鎖定、每次上限），
// 回應的格式也跟真的一樣（巢狀、伺服器時間戳已經換成數字）。
// 在 coop 根目錄開 python3 -m http.server 8765 後執行：node mini/tests/tug_live_test.cjs
// 重點是「手機時鐘不準的人」：快 40 秒、慢 40 秒、快 0.7 秒、日期錯到下一週，
// 都要能對好時、寫進伺服器認定的那一回合、一筆都不被擋，而且不會一直重新整理。
// 另外測「從分享頁點進來」：會被帶到拔河、記一筆 tugin、網址清乾淨、重新整理不重複算。
const { chromium } = require('playwright');
const PAGE = 'http://localhost:8765/mini/tug/';
const errs = [];
const H8 = 8 * 3600e3, D = 864e5;
const weekOf = (ms) => 'w' + Math.floor((ms + H8 - 4 * D) / (7 * D));
const roundOf = (ms) => Math.floor(((ms + H8 - 4 * D) % (7 * D)) / 600000);
const rkey = (i) => String(i).padStart(4, '0');
const COUNTY = /^(klu|tpe|ntpc|tyn|hsz|hsq|mia|txg|cha|nan|yun|cyi|cyq|tnn|khh|pif|ila|hua|ttt|peh|kin|lie)$/;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

// 假的 Firebase：伺服器時間＝這台機器的真實時間（頁面裡的時鐘另外撥快撥慢）
function fakeFirebase() {
  const db = { tug: {}, plays: {} };
  const log = { ok: 0, hello: 0, denied: [], signUps: 0 };
  let n = 0;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,OPTIONS' };
  const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  function patchTug(week, body, uid) {
    const now = Date.now();
    const deny = (why) => { log.denied.push(why); return [401, { error: 'Permission denied' }]; };
    if (!uid) return deny('沒有身分');
    if (week !== weekOf(now)) return deny(`週不對：寫 ${week}，伺服器是 ${weekOf(now)}`);
    const W = (db.tug[week] ||= { r: {}, c: {}, u: {}, t: {}, s: {} });
    const hasT = JSON.stringify(body[`t/${uid}`]) === '{".sv":"timestamp"}';
    if (hasT && W.t[uid] && now - W.t[uid] < 1800) return deny('1.8 秒內寫第二次');
    const cur = roundOf(now), grace = ((now + H8 - 4 * D) % 600000) < 20000;
    const roundOk = (k) => k === rkey(cur) || (grace && k === rkey(cur - 1));
    const side = body[`s/${uid}`] || W.s[uid];
    const inc = (v) => (v && v['.sv'] && v['.sv'].increment);
    const todo = [];
    let uInc = null, rInc = null;
    for (const [k, v] of Object.entries(body)) {
      const p = k.split('/');
      if (p[0] === 't') { if (p[1] !== uid || !hasT) return deny('時間戳不對'); todo.push(() => { W.t[uid] = now; }); }
      else if (p[0] === 's') { if (p[1] !== uid || !/^(a|b)$/.test(v) || (W.s[uid] && W.s[uid] !== v)) return deny('這週不能換邊'); todo.push(() => { W.s[uid] = v; }); }
      else if (p[0] === 'u') {
        const x = inc(v), had = (W.u[p[1]] || {})[uid] || 0;
        if (p[2] !== uid || !hasT || !roundOk(p[1])) return deny(`回合不對：寫 ${p[1]}，伺服器是 ${rkey(cur)}`);
        if (!Number.isInteger(x) || x < 1 || x > 30 || had + x > 900) return deny(`出力量不對：${x}`);
        uInc = [p[1], x]; todo.push(() => { (W.u[p[1]] ||= {})[uid] = had + x; });
      } else if (p[0] === 'r') {
        const x = inc(v);
        if (!hasT || !roundOk(p[1]) || p[2] !== side) return deny(`回合或隊伍不對：${k}`);
        rInc = [p[1], x]; todo.push(() => { const r = (W.r[p[1]] ||= {}); r[p[2]] = (r[p[2]] || 0) + x; });
      } else if (p[0] === 'c') {
        const x = inc(v);
        if (!hasT || !COUNTY.test(p[1]) || p[2] !== side || !Number.isInteger(x) || x < 1 || x > 30) return deny(`縣市不對：${k}`);
        todo.push(() => { const c = (W.c[p[1]] ||= {}); c[p[2]] = (c[p[2]] || 0) + x; });
      } else return deny(`不認得的路徑 ${k}`);
    }
    if ((uInc || rInc) && (!uInc || !rInc || uInc[0] !== rInc[0] || uInc[1] !== rInc[1])) return deny('回合加的力跟帳本對不起來');
    for (const f of todo) f();
    if (uInc) log.ok++; else log.hello++;
    // 回應：巢狀，伺服器值已經算好
    const out = {};
    for (const k of Object.keys(body)) {
      const p = k.split('/'); let src = W, dst = out;
      p.forEach((seg, i) => { src = src[seg]; if (i === p.length - 1) dst[seg] = src; else dst = (dst[seg] ||= {}); });
    }
    return [200, out];
  }
  async function attach(ctx) {
    await ctx.route(/identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      log.signUps++;
      const tok = `h.${b64({ user_id: `testuser${++n}xxxxxxxxxxxxxxxxxxxx` })}.s`;
      return json(route, 200, { idToken: tok, refreshToken: 'rt', id_token: tok, refresh_token: 'rt' });
    });
    await ctx.route(/firebasedatabase\.app/, (route) => {
      const req = route.request(), u = new URL(req.url()), m = req.method();
      if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const path = u.pathname.replace(/\.json$/, '').split('/').filter(Boolean); // mini, tug, w2972, r …
      let uid = '';
      try { uid = JSON.parse(Buffer.from((u.searchParams.get('auth') || '').split('.')[1], 'base64url').toString()).user_id; } catch { /* 沒帶身分 */ }
      if (path[1] === 'tug' && m === 'PATCH' && path.length === 3) { const [st, body] = patchTug(path[2], req.postDataJSON(), uid); return json(route, st, body); }
      if (path[1] === 'tug' && m === 'GET') {
        let v = (db.tug[path[2]] || {})[path[3]] || null;
        if (!['r', 'c'].includes(path[3])) return json(route, 401, { error: 'Permission denied' }); // 帳本、時間戳、選邊不公開
        const from = (u.searchParams.get('startAt') || '').replace(/"/g, '');
        if (v && from) v = Object.fromEntries(Object.entries(v).filter(([k]) => k >= from));
        return json(route, 200, v && Object.keys(v).length ? v : null);
      }
      if (path[1] === 'plays' && m === 'PUT') { const g = (db.plays[path[2]] ||= {}); g[path[3]] = (g[path[3]] || 0) + 1; return json(route, 200, g[path[3]]); }
      return json(route, 404, null);
    });
  }
  return { db, log, attach };
}

const tapBeats = (p, n) => p.evaluate((n) => new Promise((done) => {
  const S = window.__tug, btn = document.getElementById('btn-pull');
  let i = 0;
  const next = () => {
    if (i++ >= n) { done(); return; }
    const { k, period } = S.beat;
    setTimeout(() => { btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); next(); }, (Math.ceil(k + 0.05) - k) * period * 1000);
  };
  next();
}), n);

async function scenario(b, name, skewMs, maxLoads = 1) {
  const fb = fakeFirebase();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await fb.attach(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(`[${name}] ${e}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/401/.test(m.text())) errs.push(`[${name}] ${m.text()}`); });
  let loads = 0; p.on('load', () => { loads++; });
  await p.clock.install({ time: new Date(Date.now() + skewMs) });
  await p.goto(PAGE);
  await p.waitForTimeout(2500); // 粗對時＋（日期錯到別週的人）重新載入一次
  await p.waitForSelector('#sh-join:not([hidden])');
  await p.click('#j-a'); await p.selectOption('#j-county', 'tnn'); await p.click('#j-go');
  await p.waitForSelector('#sh-join', { state: 'hidden' });
  await p.waitForTimeout(1500); // 報到（拿伺服器時間）
  const clk = await p.evaluate(async () => { const c = await import('/mini/tug/tug_core.js'); return { off: c.clock.off, n: c.clock.samples.length, round: c.roundIndex(), week: c.dataWeek() }; });
  await tapBeats(p, 8);
  await p.waitForTimeout(6500); // 至少送兩輪
  const me = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sasa-tug-20')).map((k) => JSON.parse(localStorage.getItem(k))).find((m) => m.side));
  const now = Date.now(), W = fb.db.tug[weekOf(now)] || { r: {} };
  const got = Object.values(W.r).reduce((s, r) => s + (r.a || 0), 0);
  const err = Math.round(clk.off + skewMs);
  console.log(JSON.stringify({ 情境: name, 對時誤差毫秒: err, 取樣: clk.n, 頁面算的回合: clk.round, 伺服器回合: roundOf(now), 出力: me && Math.round(me.pulls * 10) / 10, 伺服器收到: got, 寫入成功: fb.log.ok, 報到: fb.log.hello, 被擋: fb.log.denied, 載入次數: loads }));
  if (Math.abs(err) > 300) errs.push(`[${name}] 對時差了 ${err} 毫秒`);
  if (clk.n < 1) errs.push(`[${name}] 沒有拿到伺服器時間`);
  if (clk.week !== weekOf(now)) errs.push(`[${name}] 週不對 ${clk.week}`);
  if (fb.log.denied.length) errs.push(`[${name}] 被規則擋：${fb.log.denied.join('、')}`);
  if (!me || me.pulls < 15) errs.push(`[${name}] 8 拍只出力 ${me && me.pulls}`);
  if (!me || got !== Math.floor(me.pulls)) errs.push(`[${name}] 伺服器收到 ${got}，手機記 ${me && me.pulls}`);
  if (Object.keys(W.r).some((k) => k !== rkey(roundOf(now)) && k !== rkey(roundOf(now) - 1))) errs.push(`[${name}] 寫到別的回合 ${Object.keys(W.r)}`);
  if (loads > maxLoads) errs.push(`[${name}] 載入了 ${loads} 次（一直重新整理？）`);
  const plays = fb.db.plays;
  if (!plays.tug || !plays.tugday) errs.push(`[${name}] 加入或每日出力沒有記到 ${JSON.stringify(plays)}`);
  await ctx.close();
}

// 從分享頁點進來：分享頁（mini/tug/w/<週>/<邊>/）把人帶到拔河、網址帶 ?in=，拔河頁記一筆 tugin 再把網址清乾淨。
// 同一個分頁重新整理不重複算；直接開拔河首頁的人不算。
async function fromSharePage(b) {
  const name = '從分享頁進來';
  const fs = require('fs'), path = require('path');
  const dir = path.resolve(__dirname, '..', 'tug', 'w');
  const week = fs.existsSync(dir) ? fs.readdirSync(dir).sort()[0] : '';
  if (!week) { errs.push(`[${name}] mini/tug/w/ 裡沒有任何一週的分享頁（跑 node mini/tests/make_tug_pages.cjs）`); return; }
  const fb = fakeFirebase();
  const count = () => Object.values(fb.db.plays.tugin || {}).reduce((a, n) => a + n, 0);
  const open = async (url) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await fb.attach(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(`[${name}] ${e}`));
    await p.goto(url);
    await p.waitForURL((u) => u.pathname === '/mini/tug/' && !u.search, { timeout: 8000 }).catch(() => errs.push(`[${name}] ${url} 沒有把人帶到乾淨的拔河網址，停在 ${p.url()}`));
    await p.waitForSelector('#sh-join:not([hidden])', { timeout: 8000 }).catch(() => errs.push(`[${name}] 被帶到拔河以後沒有出現選邊面板`));
    await p.waitForTimeout(800);
    return { ctx, p };
  };
  const a = await open(`${PAGE}w/${week}/b/`);
  if (count() !== 1) errs.push(`[${name}] 從某一邊的分享頁進來應該記 1 筆，實際 ${count()}`);
  await a.p.reload(); await a.p.waitForTimeout(1200);
  if (count() !== 1) errs.push(`[${name}] 重新整理後變成 ${count()} 筆（重複算了）`);
  await a.ctx.close();
  const n = await open(`${PAGE}w/${week}/`);
  if (count() !== 2) errs.push(`[${name}] 從不分邊的分享頁進來應該再記 1 筆，實際共 ${count()}`);
  await n.ctx.close();
  const d = await open(PAGE);
  if (count() !== 2) errs.push(`[${name}] 直接開拔河首頁不該算，實際共 ${count()}`);
  await d.ctx.close();
  console.log(JSON.stringify({ 情境: name, 用的分享頁: `w/${week}`, 記到的筆數: count() }));
}

(async () => {
  const b = await chromium.launch();
  await fromSharePage(b);
  await scenario(b, '時鐘正常', 0);
  await scenario(b, '手機快 40 秒', 40000);
  await scenario(b, '手機慢 40 秒', -40000);
  await scenario(b, '手機快 0.7 秒', 700);
  await scenario(b, '手機日期快 6 天（跑到下一週）', 6 * D, 2);
  console.log('錯誤', errs.length ? errs : '無');
  await b.close();
  if (errs.length) process.exit(1);
})();
