/* 總站首屏主打與頂端橫條：要換檔期只改這個檔。
 *
 * 規則：看台灣今天的日期，由上往下挑第一筆 from ≤ 今天 ≤ to 的；都沒有就用最後一筆（default）。
 *   - 日期寫 YYYY-MM-DD，頭尾兩天都算。檔期不要重疊（store/tests/store_playtest.cjs 會檢查）。
 *   - 中文字改了，英文 store/en.js 要跟著改一筆（測試會抓漏翻）。
 *   - 橫條 strip 放「不是主打」的那個商品，不可以跟主打連到同一頁。
 *   - 想先看某一天長什麼樣子：/store/?day=2027-01-09
 *   - 改完把 index.html 裡 heroes.js 的 ?v= 換一個新的。
 * 生日氣象台檔期對的是 Threads 三則貼文：1/9、1/13、1/17（2027-01-01 重排過）。
 */
(function () {
  'use strict';
  var BDAY = { text: '朋友快生日了？沙沙和米米零點為他開台。', link: '看生日氣象台', href: '../bday/' };
  var LIST = [
    { id: 'newyear', from: '2027-01-01', to: '2027-01-07', eyebrow: '新年主打・電子賀卡', title: ['新的一年，', '把那句話說出口。'],
      text: '寫下心裡話，變成一張會動的卡片：拆信、吹蠟燭、星星連線，還有到時間才打得開的時光膠囊。傳一個連結就送到，對方不用下載任何東西。',
      main: ['開始寫一張', '../card/#make'], more: ['看範例', '../card/#samples'], href: '../card/', label: '電子賀卡', price: '免費起・互動版 30 張 NT$150',
      cards: ['letter:newyear', 'bouquet:thanks', 'stars:love'], strip: BDAY },
    { id: 'bday', from: '2027-01-08', to: '2027-01-24', eyebrow: '一月主打・生日氣象台', title: ['有一座氣象站，', '只為他播報。'],
      text: '寫下壽星的暱稱和縣市，沙沙和米米零點開台：倒數、播報生日天氣、點亮一顆星星，再轉播你想說的話。做好就是一個連結，LINE 傳過去就能看。',
      main: ['先看完整範例', '../bday/view.html'], more: ['開始做', '../bday/#make'], href: '../bday/', label: '生日氣象台', price: '一座 NT$99・範例免費看',
      img: 'art/bday-hero.webp?v=1', strip: { text: '尾牙、同學會要玩什麼？', link: '派對題目盒 NT$149', href: '../coldoor/box/' } },
    { id: 'cny', from: '2027-01-25', to: '2027-02-06', eyebrow: '拜年主打・電子賀卡', title: ['拜年的話，', '自己寫一張。'],
      text: '寫一句只有你們懂的話，變成一張會動的賀卡：拆信、對摺，或是除夕才打得開的時光膠囊。傳一個連結就送到，長輩也不用下載任何東西。',
      main: ['開始寫一張', '../card/#make'], more: ['看範例', '../card/#samples'], href: '../card/', label: '電子賀卡', price: '免費起・互動版 30 張 NT$150',
      cards: ['letter:newyear', 'fold:any', 'capsule:newyear'], strip: { text: '年夜飯吃飽，全家要玩什麼？', link: '派對題目盒 NT$149', href: '../coldoor/box/' } },
    { id: 'valentine', from: '2027-02-07', to: '2027-02-14', eyebrow: '情人節主打・電子賀卡', title: ['喜歡你這件事，', '寫下來。'],
      text: '一束一朵一朵開的花，每朵藏一句話；一片要連成形狀才會說話的星空。寫好就是一個連結，零點一到就傳給他。',
      main: ['開始寫一張', '../card/#make'], more: ['看範例', '../card/#samples'], href: '../card/', label: '電子賀卡', price: '免費起・互動版 30 張 NT$150',
      cards: ['letter:valentine', 'bouquet:love', 'stars:valentine'], strip: BDAY },
    { id: 'default', eyebrow: '招牌作品・電子賀卡', title: ['把那句話，', '說出口。'],
      text: '寫下心裡話，變成一張會動的卡片：拆信、吹蠟燭、星星連線，還有到時間才打得開的時光膠囊。傳一個連結就送到，對方不用下載任何東西。',
      main: ['開始寫一張', '../card/#make'], more: ['看範例', '../card/#samples'], href: '../card/', label: '電子賀卡', price: '免費起・互動版 30 張 NT$150',
      cards: ['letter:bday', 'candle:love', 'stars:xmas'], strip: BDAY }
  ];
  // 台灣沒有日光節約時間，固定 +8 小時
  function today() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }
  function pick(day) { return LIST.filter(function (h) { return !h.from || (h.from <= day && day <= h.to); })[0]; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function link(cls, pair) { var a = el('a', cls, pair[0]); a.href = pair[1]; return a; }
  function draw(h) {
    var strip = document.getElementById('strip'), hero = document.getElementById('hero');
    strip.textContent = ''; strip.append(el('span', '', h.strip.text), link('', [h.strip.link, h.strip.href]));
    var left = el('div'), h1 = el('h1');
    h.title.forEach(function (line, i) { if (i) h1.append(el('br')); h1.append(line); });
    var go = el('div', 'go'); go.append(link('btn primary', h.main), link('btn', h.more));
    left.append(el('p', 'eyebrow', h.eyebrow), h1, el('p', 'lead', h.text), go);
    var art = el('a', 'hero-art'); art.href = h.href; art.setAttribute('aria-label', h.label);
    if (h.img) { var im = el('img'); im.src = h.img; im.alt = ''; im.width = 1200; im.height = 960; art.append(im); art.classList.add('photo'); }
    else h.cards.forEach(function (c, i) { var d = el('div', 'c c' + (i + 1)); d.dataset.thumb = c; art.append(d); });
    art.append(el('span', 'price-tag', h.price));
    hero.textContent = ''; hero.append(left, art); hero.dataset.hero = h.id;
  }
  var q = new URLSearchParams(location.search).get('day');
  window.StoreHero = { list: LIST, pick: pick, today: today };
  draw(pick(/^\d{4}-\d\d-\d\d$/.test(q || '') ? q : today()));
})();
