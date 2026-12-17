// 沙沙陪你專注：成就（12 項，GPT 12/17 設計）
// 純資料＋判斷，不碰畫面；網頁版只記錄，Steam 版透過 window.sasaApp.unlockAchievement 回報。
// 累計值（earned、focusMinTotal、days）只增不減，未來加入花金沙的功能也不影響成就。
(function (root) {
  const LIST = [
    { id: 'FIRST_FOCUS', name: '先陪你二十五分鐘', test: (a) => a.focusSessions >= 1 },
    { id: 'FIRST_BREAK', name: '小爪離開鍵盤', test: (a) => a.breaks >= 1 },
    { id: 'FIRST_FRIEND', name: '探出一雙小耳朵', test: (a) => a.friends >= 1 },
    { id: 'WEATHER_CHANGE', name: '桌角變天了', test: (a) => a.weatherChanged },
    { id: 'FOUR_IN_A_DAY', name: '四顆番茄，剛好一盤', test: (a) => a.todayCount >= 4 },
    { id: 'THREE_FRIENDS', name: '再搬兩張椅子', test: (a) => a.friends >= 3 },
    { id: 'FIVE_HOURS', name: '五小時的小腳印', test: (a) => a.focusMinTotal >= 300 },
    { id: 'SEVEN_DAYS', name: '七天都有你的位子', test: (a) => a.days >= 7 },
    { id: 'ALL_FRIENDS', name: '右下角大合照', test: (a) => a.friends >= 9 },
    { id: 'SAND_50', name: '口袋沉甸甸', test: (a) => a.earned >= 50 },
    { id: 'TWENTY_FIVE_DAYS', name: '老位子，老朋友', test: (a) => a.days >= 25 },
    { id: 'SAND_100', name: '沙沙的百寶袋', test: (a) => a.earned >= 100 },
  ];
  // stats：{ focusSessions, breaks, friends, weatherChanged, todayCount, focusMinTotal, days, earned }
  // have：已解鎖的 id 陣列。回傳這次新解鎖的成就（照清單順序）。
  function newlyUnlocked(stats, have) {
    return LIST.filter((x) => !have.includes(x.id) && x.test(stats));
  }
  const api = { LIST, newlyUnlocked };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SasaAchieve = api;
})(typeof window !== 'undefined' ? window : globalThis);
