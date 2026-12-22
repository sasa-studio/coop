// 收衣服檢定的等第（遊戲本體和分享頁產生器共用，稱號只寫在這裡）。
// 改了稱號或講評，要重跑 node mini/tests/make_share_pages.cjs，把每個等第的分享頁和預覽圖一起換掉。
// id 會出現在分享網址（/mini/laundry/r/<id>/）和遊玩計數（laundryg<id>），定了就不要改。
export const QUIZ = {
  id: 'laundry',
  title: '午後雷陣雨收衣服檢定',
  url: 'https://sasa-games.web.app/mini/laundry/',
  site: 'sasa-games.web.app/mini/laundry',
  label: '你的收衣服稱號',
  unit: '衣服乾燥率',
  cta: '換你收收看',
  pitch: '三個下午、一分鐘，看你家陽台撐不撐得過西北雨。',
};
export const GRADES = [
  { id: 's', min: 92, g: '甲上', name: '陽台閃電俠', face: 'tea2', say: '雲還沒到，你已經收完在喝茶了。' },
  { id: 'a', min: 78, g: '甲', name: '看天收衣達人', face: 'great2', say: '只有一兩件沾到雨，吹一下就好。' },
  { id: 'b', min: 60, g: '乙', name: '差一點就乾了', face: 'think2', say: '看到雲才收就慢了，下次早一點。' },
  { id: 'c', min: 40, g: '丙', name: '又要重洗一輪', face: 'huh2', say: '衣服淋得比我沙浴還徹底。' },
  { id: 'd', min: 0, g: '丁', name: '陽台在下雨', face: 'cry2', say: '明天大概要帶著濕氣出門了。' },
];
export const gradeOf = (score) => GRADES.find((g) => score >= g.min);
