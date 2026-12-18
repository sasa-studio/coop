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
 * 連結、文案只改這裡，所有頁面一起更新。
 */
(function () {
  'use strict';
  if (window.__sasaLinePromo) return;
  window.__sasaLinePromo = true;

  var CFG = {
    url: 'https://store.line.me/stickershop/author/6827043/zh-Hant',
    title: '沙沙的 LINE 貼圖',
    sub: '天氣台、淡定回覆、吃貨日常…共 12 組',
    cta: '去逛逛'
  };

  var me = document.currentScript;
  var into = me && me.getAttribute('data-into');
  var when = me && me.getAttribute('data-when');
  var compact = me && me.hasAttribute('data-compact');
  var pos = (me && me.getAttribute('data-pos')) || 'br';
  var base = me ? me.src.replace(/js\/line_promo\.js.*$/, '') : '';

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
    a.setAttribute('aria-label', CFG.title + '（LINE STORE）');
    var img = document.createElement('img');
    img.alt = '';
    img.src = base + 'js/line_promo_sasa.webp';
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
