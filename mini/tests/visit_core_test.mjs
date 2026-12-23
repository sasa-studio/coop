// 進站計數「這次要不要記」的判斷（不用開瀏覽器，PR 自動檢查會跑）：node mini/tests/visit_core_test.mjs
// 要開瀏覽器的整套檢查在 visit_test.cjs。
import { shouldCount, isBot } from '../visit.js';

let fails = 0;
const ok = (cond, what) => { if (!cond) { fails++; console.log('✗', what); } };
const today = '20261224';

// 真人會用的瀏覽器（含 IG、Threads、LINE、臉書的內建瀏覽器）都要算
const HUMANS = {
  'iPhone Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Android Chrome': 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  'Samsung Internet': 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  'IG 內建': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 360.0.0.30.76 (iPhone15,2; iOS 18_1; zh_TW; zh-Hant; scale=3.00; 1179x2556; 666112345)',
  'Threads 內建': 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.81 Mobile Safari/537.36 Barcelona 360.0.0.36.109 Android (34/14; 420dpi; 1080x2400; Google/google; Pixel 8; shiba; shiba; zh_TW; 666000000)',
  'LINE 內建': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0 LIFF',
  '臉書內建': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/491.0.0.48.110;FBBV/666000000;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/zh_TW;FBOP/5;FBRV/0;IABMV/1]',
  '電腦 Chrome': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'CUBOT 手機（牌子名有 bot）': 'Mozilla/5.0 (Linux; Android 13; CUBOT X70) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
};
for (const [name, ua] of Object.entries(HUMANS)) {
  ok(!isBot(ua), `${name} 不是機器人`);
  ok(shouldCount({ ua, today }), `${name} 第一次來要算`);
}

// 不是人的訪客不算
const BOTS = {
  Googlebot: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  Bingbot: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  '臉書／LINE 預覽': 'facebookexternalhit/1.1;line-poker/1.0',
  'Threads／IG 預覽': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  Twitterbot: 'Twitterbot/1.0',
  TelegramBot: 'TelegramBot (like TwitterBot)',
  Slackbot: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  Baiduspider: 'Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)',
  'Yahoo Slurp': 'Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)',
  GPTBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  無頭瀏覽器: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
  Lighthouse: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
  PageSpeed: 'Mozilla/5.0 (compatible; Google Page Speed Insights) PageSpeed',
};
for (const [name, ua] of Object.entries(BOTS)) {
  ok(isBot(ua), `${name} 是機器人`);
  ok(!shouldCount({ ua, today }), `${name} 不算`);
}

const ua = HUMANS['iPhone Safari'];
ok(!shouldCount({ ua, today, webdriver: true }), '自動測試（webdriver）不算');
ok(!shouldCount({ ua, today, staff: true }), '自己人不算');
ok(!shouldCount({ ua, today, seenDay: today }), '今天算過了就不再算');
ok(shouldCount({ ua, today, seenDay: '20261223' }), '昨天算過，今天再來要算');
ok(shouldCount({ ua, today, seenDay: undefined }), '這一頁沒算過要算');
ok(shouldCount({ today }), '讀不到瀏覽器名稱也照算');

console.log(fails ? `\n有 ${fails} 項沒過` : '進站計數判斷：全部通過');
process.exit(fails ? 1 : 0);
