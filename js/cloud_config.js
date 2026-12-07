// 排行榜等需要存資料的功能：Firebase 專案 sasa-games（Spark 免費方案，即時資料庫在新加坡）。
// 這組是前端公開識別碼（跟 TURN 一樣放在公開網站）；資料安全靠 firebase/database.rules.json：
// 只能讀排行榜、玩家（匿名身分，不用登入）只能寫自己的格子、欄位有範圍檢查、不能刪。
// 額度用完只會暫停到下個月，不會收費（沒有綁信用卡）。
export const CLOUD_CONFIG = {
  apiKey: 'AIzaSyAVeT5-jBbCuXIMUPj01B3ECZDNGzKGbAQ',
  databaseURL: 'https://sasa-games-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'sasa-games',
};
