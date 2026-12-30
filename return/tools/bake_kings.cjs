// 把選單的十二張大王頭像烤成一張 assets/kings.webp（每格 400×240，一排 4 張，順序同 main.js 的 ORDER）。
// 新增大王、改大王的圖或場景後重跑：node return/tools/bake_kings.cjs
const L = require('../tests/lib.cjs'), path = require('path');
(async () => { const { srv, base } = await L.serve(), b = await L.launch(), p = await b.newPage(); await p.goto(base); await p.waitForSelector('body[data-ready]', { timeout: 30000 });
  const url = await p.evaluate(async () => { const O = __r.ORDER, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1600; c.height = Math.ceil(O.length / 4) * 240; for (const [i, lv] of O.entries()) { await __r.need(lv); g.save(); g.translate((i % 4) * 400, Math.floor(i / 4) * 240); __r.portrait(g, lv); g.restore(); } return c.toDataURL('image/webp', 0.88); });
  const f = path.join(__dirname, '../assets/kings.webp'), d = Buffer.from(url.split(',')[1], 'base64'); L.fs.writeFileSync(f, d); console.log(d.length, 'bytes'); await b.close(); srv.close(); })();
