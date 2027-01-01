// 題目盒依來源換首屏：?for=代號。標題換成那個場合，對應的包排第一個。沒帶或打錯就是原本的樣子。
// 要在第一次畫出來之前換好，所以是一般 script，不是 module。代號跟 packs/ 的檔名一樣，另外加 weiya（尾牙，對應春酒包）。
window.boxFor = (() => {
  const LEAD = '把連結丟到群組，30 秒內講出對的答案。';
  const T = { // 標題兩行、第二句、對應的包、免費試玩哪一包（只有 weiya、cny 是免費的）
    wedding: ['喜宴還沒上菜，', '同桌先玩一局', '同桌的人互相不認識，也能玩起來。'],
    weiya: ['尾牙等上菜，', '同桌先比一局', '越少人想到的，分數越高。', 'spring'],
    spring: ['春酒等上菜，', '同桌先比一局', '主管和新同事都答得出來。'],
    newyear: ['離十二點還很久，', '圍著桌子玩一局', '年夜飯吃完到放鞭炮之間，剛好來一包。', 'newyear', 'cny'],
    reunion: ['同學都到了，', '看誰還記得', '越少人想到的，分數越高。'],
    valentine: ['兩個人，', '也能比一局', '越少人想到的，分數越高。'],
    kids: ['這一局，', '小孩會贏大人', '越少人想到的，分數越高。'],
    latenight: ['宵夜還沒來，', '先比一局', '越少人想到的，分數越高。'],
    retro: ['這一局，', '是爸媽的主場', '越少人想到的，分數越高。'],
  };
  const k = new URLSearchParams(location.search).get('for') || '', t = Object.hasOwn(T, k) ? T[k] : null, $ = (id) => document.getElementById(id);
  const two = (el, a, b) => el.replaceChildren(a, document.createElement('br'), b);
  if (t) {
    two($('h-t'), t[0], t[1]); two($('h-l'), LEAD, t[2]);
    if (t[4]) $('try').href = '../?pack=' + t[4];
  }
  return { keys: Object.keys(T), packs() { if (!t) return; const li = $(t[3] || k); li.classList.add('pick'); li.parentNode.prepend(li); } };
})();
