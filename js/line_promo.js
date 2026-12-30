/* 沙沙 LINE 貼圖宣傳小卡（所有沙沙遊戲與網頁共用一份）
 * 老闆 2026-12-18：沙沙所有曝光點都要順便宣傳 LINE 貼圖並附上架連結。
 *
 * 用法（放在 </body> 前）：
 *   <script src="../js/line_promo.js" data-into="#screen-title .title-wrap"></script>
 *     → 把小卡放進標題畫面（畫面被重畫時會自動補回去）。
 *   <script src="../js/line_promo.js" data-when="#home.on"></script>
 *     → 右下角浮動小按鈕，只在 data-when 指的元素存在時顯示（例如只在首頁）。
 *   data-compact：小卡只顯示一行（給空間小的標題畫面）。
 *   data-pos="tl|tr|bl|br"：浮動按鈕放哪個角（預設 br 右下）。
 * 連結、文案只改這裡，所有頁面一起更新。組數寫「幾組以上」、放最前面：新的一組上架不用每次改，畫面窄被「…」切掉時也看得到。
 * store/index.html、store/en.js、studio/index.html 也有寫組數，要改就一起改。
 */
(function () {
  'use strict';
  if (window.__sasaLinePromo) return;
  window.__sasaLinePromo = true;

  var CFG = {
    url: 'https://store.line.me/stickershop/author/6827043/zh-Hant',
    title: '沙沙的 LINE 貼圖',
    sub: '15 組以上：天氣台、吃貨日常…',
    cta: '去逛逛'
  };
  // 英文模式（js/i18n.js 切到 EN 時）
  if (window.SasaI18n && window.SasaI18n.lang === 'en') {
    CFG = { url: 'https://store.line.me/stickershop/author/6827043/en', title: "Sasa's LINE Stickers", sub: '15+ sets: weather, foodie days…', cta: 'Shop' };
  }

  // 天氣台貼圖的主圖縮小版（內嵌，免得各遊戲路徑不同找不到圖）
  var ICON = 'data:image/webp;base64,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';

  var me = document.currentScript;
  var into = me && me.getAttribute('data-into');
  var when = me && me.getAttribute('data-when');
  var compact = me && me.hasAttribute('data-compact');
  var pos = (me && me.getAttribute('data-pos')) || 'br';

  var css = [
    '.sasa-line{display:flex;align-items:center;gap:10px;margin:12px auto 0;max-width:340px;padding:8px 10px 8px 8px;',
    'border-radius:18px;background:#fff;color:#4a3426;text-decoration:none;text-align:left;',
    'box-shadow:0 3px 0 rgba(74,52,38,.18),0 6px 16px rgba(0,0,0,.12);font:inherit;line-height:1.25;',
    'transition:transform .25s cubic-bezier(.34,1.56,.64,1);-webkit-tap-highlight-color:transparent;pointer-events:auto}',
    '.sasa-line:hover{transform:translateY(-2px) scale(1.02)}',
    '.sasa-line:active{transform:scale(.96)}',
    '.sasa-line img{width:44px;height:44px;flex:none;border-radius:12px;background:#fff3dc;object-fit:contain}',
    '.sasa-line .t{flex:1;min-width:0}',
    '.sasa-line b{display:block;font-size:15px;white-space:nowrap}',
    '.sasa-line small{display:block;font-size:12px;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.sasa-line .go{flex:none;padding:7px 12px;border-radius:999px;background:#06c755;color:#fff;font-size:13px;font-weight:700}',
    '.sasa-line.compact{max-width:260px;padding:5px 6px 5px 5px;gap:8px}',
    '.sasa-line.compact img{width:32px;height:32px;border-radius:9px}',
    '.sasa-line.compact small{display:none}',
    '.sasa-line.float{position:fixed;right:12px;bottom:12px;z-index:9999;margin:0;max-width:240px;',
    'padding:5px 6px 5px 5px;gap:8px;animation:sasaLineIn .5s cubic-bezier(.34,1.56,.64,1) both}',
    '.sasa-line.float img{width:32px;height:32px;border-radius:9px}',
    '.sasa-line.float small{display:none}',
    '.sasa-line.float.tl,.sasa-line.float.tr{top:max(12px,env(safe-area-inset-top));bottom:auto}',
    '.sasa-line.float.tl,.sasa-line.float.bl{left:12px;right:auto}',
    '@keyframes sasaLineIn{from{transform:translateY(30px) scale(.8);opacity:0}to{transform:none;opacity:1}}',
    '@media (max-height:420px){.sasa-line.float{display:none}}'
  ].join('');

  function card(extra) {
    var a = document.createElement('a');
    a.className = 'sasa-line' + (extra ? ' ' + extra : '');
    a.href = CFG.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.setAttribute('aria-label', CFG.title + (CFG.cta === 'Shop' ? ' (LINE STORE)' : '（LINE STORE）'));
    var img = document.createElement('img');
    img.alt = '';
    img.src = ICON;
    img.onerror = function () { img.remove(); };
    var t = document.createElement('span'); t.className = 't';
    var b = document.createElement('b'); b.textContent = CFG.title;
    var s = document.createElement('small'); s.textContent = CFG.sub;
    t.appendChild(b); t.appendChild(s);
    var go = document.createElement('span'); go.className = 'go'; go.textContent = CFG.cta;
    a.appendChild(img); a.appendChild(t); a.appendChild(go);
    // 點小卡不要被遊戲的全域點擊／按鍵處理吃掉
    ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (ev) {
      a.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
    });
    return a;
  }

  function start() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);

    if (into) {
      var sync = function () {
        var hosts = document.querySelectorAll(into);
        for (var i = 0; i < hosts.length; i++) {
          if (!hosts[i].querySelector(':scope > .sasa-line')) hosts[i].appendChild(card(compact ? 'compact' : ''));
        }
      };
      sync();
      new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
    } else {
      var pill = card('float ' + pos);
      var place = function () {
        var show = !when || !!document.querySelector(when);
        if (show && !pill.parentNode) document.body.appendChild(pill);
        else if (!show && pill.parentNode) pill.remove();
      };
      place();
      new MutationObserver(place).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-scr'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
