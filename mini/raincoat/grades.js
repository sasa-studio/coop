// 穿雨衣檢定的等第與作品設定（遊戲本體和分享頁產生器共用，稱號只寫在這裡）。
// 改了稱號或講評，要重跑 node mini/tests/make_share_pages.cjs raincoat，把每個等第的分享頁和預覽圖一起換掉。
// id 會出現在分享網址（/mini/raincoat/r/<id>/）和遊玩計數（raincoatg<id>），定了就不要改。
export const QUIZ = {
  id: 'raincoat',
  title: '紅燈 60 秒穿雨衣檢定',
  short: '穿雨衣檢定',
  url: 'https://sasa-games.web.app/mini/raincoat/',
  site: 'sasa-games.web.app/mini/raincoat',
  label: '你的穿雨衣稱號',
  unit: '乾爽度',
  cta: '換你穿穿看',
  again: '再穿一次',
  pitch: '三個晚上、一分鐘，看你綠燈亮之前穿不穿得好雨衣。',
  hi: 75,                         // 幾分以上算高分（分數變綠色、分享文字用得意的那句）
  days: ['週二', '週四', '週五'],
  saveName: '穿雨衣檢定結果.png',
  tails: { good: '換你，看綠燈亮之前穿不穿得好：', bad: '你應該不會比我還慘吧：' },
  // 標題裡的 \u200b＝可以換行的地方（照詞斷行，見 quiz.js 的 nextBox）
  next: [['../laundry/', '另一件', '午後雷陣雨\u200b收衣服檢定'], ['../tug/', '全台對戰', '沙沙世紀大拔河：\u200b本週你站哪邊']],
};
export const GRADES = [
  { id: 's', min: 90, g: '甲上', name: '雨衣快打旋風', face: 'great2', say: '紅燈還沒跳一半，你已經穿好了。' },
  { id: 'a', min: 75, g: '甲', name: '機車通勤老手', face: 'hi2', say: '褲管有一點濕，其他完美。' },
  { id: 'b', min: 58, g: '乙', name: '邊騎邊拉拉鍊', face: 'think2', say: '綠燈亮的時候，拉鍊還在半路上。' },
  { id: 'c', min: 40, g: '丙', name: '後面在按喇叭', face: 'wow2', say: '穿到一半綠燈了，後面的人都在等你。' },
  { id: 'd', min: 0, g: '丁', name: '乾脆淋回家', face: 'cry2', say: '算了，反正都濕了。' },
];
export const gradeOf = (score) => GRADES.find((g) => score >= g.min);
