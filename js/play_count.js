// 遊戲計數：看得到「每款遊戲幾個人打開、幾個人真的開始玩」。
// 沿用小檢定那套匿名計數（mini/plays/<代號>/<台北日期>，只加總數、不記是誰），每支裝置每天每種只記一次。
// 記的代號：<遊戲>v 打開遊戲頁、<遊戲> 真的開始玩（畫面進到遊玩狀態，單人、開房間、被朋友邀請都算）。
// 自己人（?staff=1）、機器人、自動測試都不算（判斷在 mini/visit.js 與 rally.js 的 logPlay）。
// 只看畫面狀態，不碰遊戲程式；放在頁尾，壞了也不影響遊戲：
//   <script type="module">import('../js/play_count.js?v=1').then((m) => m.watch('bakery', 'body.playing')).catch(() => {});</script>
import { countVisit } from '../mini/visit.js';
import { hit } from './shop_count.js?v=1';

// playing：CSS 選擇器（找得到＝正在玩），或回傳 true／false 的函式
export function watch(game, playing) {
  countVisit(game);
  const on = typeof playing === 'function' ? playing : () => !!document.querySelector(playing);
  const timer = setInterval(() => {
    if (document.visibilityState === 'hidden' || !on()) return;
    clearInterval(timer);
    hit(game);
  }, 1000);
}
