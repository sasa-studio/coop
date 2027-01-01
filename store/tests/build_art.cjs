// 總站縮圖排版：把 capture_art.cjs 截下來的真畫面排成同一種比例與風格（純色底、一個重點、同一種影子）。
// 用法：node store/tests/build_art.cjs <素材資料夾> <輸出資料夾>  → 輸出 PNG，再轉 webp 放 store/art/。
// 圖上的字都是原本頁面或成品裡的字；另外加的只有分享圖的工作室名。
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const [R, OUT] = process.argv.slice(2).map((x) => path.resolve(x)); const REPO = path.resolve(__dirname, '../..');
const r = (f) => 'file://' + R + '/' + f, c = (f) => 'file://' + REPO + '/' + f, o = (f) => 'file://' + REPO + '/store/art/' + f;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const stars = (n, w, h) => Array.from({ length: n }, () => `<i style="position:absolute;left:${rnd() * w}px;top:${rnd() * h}px;width:${2 + rnd() * 3}px;height:${2 + rnd() * 3}px;border-radius:9px;background:#fff6e3;opacity:${.3 + rnd() * .6}"></i>`).join('');
const box = (f, x, y, w, rot = 0, extra = '') => `<img src="${f}" style="left:${x}px;top:${y}px;width:${w}px;transform:rotate(${rot}deg);${extra}">`;
const card = 'border-radius:16px;box-shadow:0 18px 30px -14px rgba(50,25,10,.45);';
const phone = 'border-radius:34px;border:7px solid #10143a;box-shadow:0 34px 50px -20px rgba(5,8,40,.8);';
const crop = (f, x, y, w, h, cut, rot = 0, extra = '') => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;overflow:hidden;transform:rotate(${rot}deg);${extra}"><img src="${f}" style="position:absolute;${cut}"></div>`;
const T = {
  'bday-hero': [1200, 960, '#2a2f66', () => stars(90, 1200, 960) + box(r('bday_count.png'), 96, 196, 330, -7, phone) + box(r('bday_weather.png'), 774, 196, 330, 7, phone) + box(r('bday_star.png'), 420, 138, 360, 0, phone)],
  'bday-wide': [1320, 578, '#2a2f66', () => stars(70, 1320, 578)
    + box(r('bday_wx.png'), 706, 122, 430, 3, card + 'border-radius:24px;')
    + box(c('bday/art/mimi_laugh.webp'), 190, 200, 196) + box(c('bday/art/sasa_love2.webp'), 350, 130, 290)],
  shop: [720, 450, '#f0d08a', () => [['颱風停業', 28, 62, -4], ['今日完售', 256, 50, 0], ['預訂已額滿', 484, 62, 4]].map(([i, x, y, a]) => crop(r(`shop_${i}.png`), x, y, 208, 344, 'width:208px;left:0;top:-12px', a, card)).join('')],
  gift: [720, 450, '#f6dcc0', () => box(r('gift_stage.png'), 150, 2, 448)],
  website: [720, 450, '#cddac4', () => `<div style="position:absolute;left:56px;top:46px;width:608px;height:358px;overflow:hidden;background:#fff;${card}"><div style="height:22px;background:#e7e1d6;display:flex;gap:6px;align-items:center;padding-left:12px"><u></u><u></u><u></u></div><img src="${r('web.png')}" style="position:absolute;left:0;top:22px;width:608px"></div>`],
  // 同一個字：左半是原圖、右半是轉好的印刷檔
  print: [720, 450, '#dcdfe4', () => crop(c('print/art/zoom_before.webp'), 65, 32, 590, 386, 'width:590px;left:0;top:0', 0, card) + crop(c('print/art/zoom_after.webp'), 372, 32, 283, 386, 'width:590px;left:-307px;top:0', 0, 'border-radius:0 16px 16px 0;')
    + '<div style="position:absolute;left:369px;top:20px;width:6px;height:410px;border-radius:6px;background:#2f2620"></div><div style="position:absolute;left:350px;top:203px;width:44px;height:44px;border-radius:50%;background:#2f2620"><svg viewBox="0 0 44 44" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M17 15l-7 7 7 7M27 15l7 7-7 7"/></svg></div>'],
  pets: [720, 450, '#f4d6c2', () => box(r('pet1.png'), 24, 110, 236, -4) + box(r('pet2.png'), 242, 104, 236) + box(r('pet3.png'), 462, 110, 236, 4)],
  stickers: [720, 450, '#cfe0da', () => box(r('love_13.png'), 8, 130, 226, -3) + box(r('love_08.png'), 228, 104, 262) + box(r('love_14.png'), 486, 130, 226, 3)],
  line: [1320, 578, '#bfe0c6', () => [['01', 44, -4], ['07', 290, 2], ['38', 532, 0], ['26', 786, -2], ['11', 1030, 4]].map(([n, x, a]) => box(r(`day_${n}.png`), x, 180, 250, a)).join('')],
  avatar: [720, 450, '#e4d5de', () => [['avatar_person', 40], ['avatar_brand', 260], ['avatar_demo', 480]].map(([f, x]) => crop(c(`studio/art/${f}.webp`), x, 125, 200, 200, ({ avatar_demo: 'width:176px;left:12px;top:14px', avatar_brand: 'width:156px;left:22px;top:20px' })[f] || 'width:200px;left:0;top:0', 0, 'background:#fff;border-radius:50%;box-shadow:0 18px 30px -14px rgba(50,25,10,.45);')).join('')],
  planner: [720, 450, '#ecc07a', () => box(r('pf-08.png'), 330, 64, 340, 7, card) + box(r('pf-07.png'), 212, 92, 356, 2, card) + box(r('pf-01.png'), 48, 82, 372, -4, card)],
  'planner-free': [720, 450, '#c9d6de', () => box(r('pr-03.png'), 298, 74, 372, 5, card) + box(r('pr-02.png'), 56, 88, 392, -3, card)],
};
const TILES = ['card_hero', 'bday-wide', 'coldoor-box', 'line', 'print', 'shop'];
const tileSrc = (n) => (n === 'card_hero' ? r('card_hero.png') : n === 'coldoor-box' ? o(n + '.webp') : 'file://' + OUT + '/' + n + '.png');
const OG = () => `<div style="position:absolute;left:64px;top:176px;font-family:'Noto Serif TC';color:#2f2620"><div style="font-size:74px;font-weight:900;letter-spacing:.06em">沙漏工作室</div><div style="font-size:30px;margin-top:20px;color:#5d4f44;font-weight:600;line-height:1.6">電子賀卡、生日氣象台<br>貼圖和免費小遊戲</div><div style="font:700 22px system-ui;margin-top:30px;color:#c0573e">sasa-games.web.app/store</div></div>`
  + TILES.map((n, i) => `<div style="position:absolute;left:${556 + (i % 2) * 304}px;top:${39 + Math.floor(i / 2) * 189}px;width:288px;height:173px;border-radius:18px;overflow:hidden;background:${(T[n] || [])[2] || '#ebe4d8'}"><img src="${tileSrc(n)}" style="width:100%;height:100%;object-fit:${/wide|line/.test(n) ? 'contain' : 'cover'}"></div>`).join('');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1320, height: 960 } });
  const shot = async (name, w, h, bg, html) => {
    const f = path.join(OUT, '_.html');
    fs.writeFileSync(f, `<meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@600;900&display=swap"><style>body{margin:0}#a{position:relative;overflow:hidden;width:${w}px;height:${h}px;background:${bg}}#a>img{position:absolute}u{width:9px;height:9px;border-radius:9px;background:#c9bfb0}</style><div id="a">${html}</div>`);
    await p.goto('file://' + f, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
    const bad = await p.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src)); if (bad.length) console.log('缺圖', name, bad);
    await p.locator('#a').screenshot({ path: `${OUT}/${name}.png` });
  };
  for (const [n, [w, h, bg, f]] of Object.entries(T)) await shot(n, w, h, bg, f());
  await shot('og', 1200, 630, '#f6f1e9', OG());
  await b.close();
})();
