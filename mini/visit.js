// 進站計數：有人把這一頁開起來，就在 mini/plays/<頁>v/<台北日期> 記一筆（收衣服是 laundryv、拔河是 tugv、小檢定首頁是 hubv）。
// 主控台把它跟「幾個人按開始」（mini/plays/<作品>）放在一起看，就知道一則貼文帶了多少人進來、其中多少人真的玩。
// 每支裝置每天每頁只記一次。機器人、自動測試、還沒被看到的背景分頁、自己人都不算。
// 自己人：任何一頁的網址加 ?staff=1 開一次，這支裝置之後的進站與遊玩都不記（遊玩那邊由 rally.js 的 logPlay 擋）；?staff=0 取消。
// 各頁用 import('…/visit.js').then((m) => m.countVisit('頁')).catch(() => {}) 動態載入：這支檔出任何狀況都不會拖累遊戲。
// 注意：這裡只能用 rally.js 本來就有的 logPlay、dayKey。rally.js 沒帶版本號，剛上線那幾分鐘回訪的人手上可能還是舊的那一份。
import { logPlay, dayKey } from './rally.js';

const LS_SEEN = 'sasa-mini-seen';   // { 頁: 最後一次記到的日期 }
const LS_STAFF = 'sasa-mini-staff'; // '1'＝自己人（rally.js 的 logPlay 也讀這個）
const BOT = /bot\b|spider|crawl|slurp|externalhit|headless|lighthouse|pagespeed|prerender/i;
// 搜尋引擎、連結預覽、監測工具這類不是人的訪客（CUBOT 是手機牌子，不是機器人）
export const isBot = (ua) => BOT.test(ua) && !/cubot/i.test(ua);

// 這次要不要記（純判斷，mini/tests/visit_core_test.mjs 直接驗這個）
export function shouldCount({ ua = '', webdriver = false, staff = false, seenDay = '', today }) {
  return !webdriver && !isBot(ua) && !staff && seenDay !== today;
}

function readSeen() {
  try {
    const v = JSON.parse(localStorage.getItem(LS_SEEN) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; } // 無痕模式或內容壞了：當作沒記過
}

// 只有設定或取消「自己人」的那一次會出現，一般訪客看不到
function toast(text) {
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.textContent = text;
  el.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9999;box-sizing:border-box;max-width:88vw;padding:10px 16px;'
    + 'border:3px solid #3b2a20;border-radius:14px;background:#fffaf1;color:#3b2a20;box-shadow:0 4px 0 #3b2a20;text-align:center;'
    + 'font:700 14px/1.5 "Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 6000);
}

// 讀網址上的 ?staff=：設定或取消「自己人」，並把這個參數從網址拿掉（免得連結被轉傳出去，別人也變成自己人）。回傳現在是不是自己人。
function readStaff() {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('staff')) {
      const on = q.get('staff') !== '0';
      if (on) localStorage.setItem(LS_STAFF, '1'); else localStorage.removeItem(LS_STAFF);
      q.delete('staff');
      const rest = q.toString().replace(/=(?=&|$)/g, ''); // ?mock 這種沒有值的參數不要多一個等號
      history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
      toast(on ? '已設定：這支裝置的進站和遊玩不列入統計。' : '已取消：這支裝置會列入統計。');
    }
    return localStorage.getItem(LS_STAFF) === '1';
  } catch { return false; } // 無痕模式存不了：當一般訪客
}

// page：laundry、raincoat、tug、hub 這種代號（後面會加 v，整個代號最多 16 個字、只能小寫英數）
export function countVisit(page) {
  const staff = readStaff(); // 分頁還在背景也先處理，設定才不會漏
  const go = () => {
    const today = dayKey();
    if (!shouldCount({ ua: navigator.userAgent, webdriver: !!navigator.webdriver, staff, seenDay: readSeen()[page], today })) return;
    // 寫成功才記「今天算過了」：剛好連不上的話，下次進來會再試
    Promise.resolve(logPlay(`${page}v`)).then((n) => {
      if (n == null) return;
      try { const seen = readSeen(); seen[page] = today; localStorage.setItem(LS_SEEN, JSON.stringify(seen)); } catch { /* 無痕模式 */ }
    });
  };
  if (document.visibilityState !== 'hidden') { go(); return; }
  document.addEventListener('visibilitychange', function on() {
    if (document.visibilityState === 'hidden') return;
    document.removeEventListener('visibilitychange', on);
    go();
  });
}
