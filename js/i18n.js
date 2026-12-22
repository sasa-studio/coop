/* 沙漏工作室共用中英切換（老闆 2026-12-22：網頁要全中文，並且可以切英文）
 *
 * 用法：
 *   <head> 放 <script src="../js/i18n.js"></script>（要在 head，英文模式才不會先閃一下中文）
 *   </body> 前放該頁的英文對照表 <script src="en.js"></script>，內容是 SasaI18n.add({ '中文原句': 'English', ... })
 *   程式產生的字用 SasaI18n.t('中文', 'English')。
 *
 * 規則：
 *   - 預設中文。網址 ?lang=en／?lang=zh 或按右上角「中／EN」都會記在這台裝置（localStorage 'sasa-lang'），換頁、內嵌框都跟著。
 *   - 只翻譯頁面載入當下的靜態文字（文字節點整句比對＋alt／placeholder／aria-label／title）。
 *     使用者自己寫的內容是程式之後才放進去的，不會被翻到。
 *   - 切換語言＝存起來後重新整理（最穩，不會半中半英）。
 *   - <html data-i18n-slot="選擇器"> 可指定切換鈕放哪裡；沒指定就放進 body > header，再沒有就浮在右上角。
 */
(function () {
  'use strict';
  if (window.SasaI18n) return;
  var KEY = 'sasa-lang';
  var q = null;
  try { q = new URLSearchParams(location.search).get('lang'); } catch (e) {}
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  var lang = q === 'en' || q === 'zh' ? q : (saved === 'en' || saved === 'zh' ? saved : 'zh');
  if (q === 'en' || q === 'zh') { try { localStorage.setItem(KEY, q); } catch (e) {} }
  var dict = {};
  var root = document.documentElement;
  root.lang = lang === 'en' ? 'en' : 'zh-Hant-TW';
  if (lang === 'en') root.classList.add('i18n-wait');

  // 英文模式：翻好前先藏起來（最多 1.5 秒保險）
  var st = document.createElement('style');
  st.textContent = 'html.i18n-wait body{visibility:hidden}' +
    '.sasa-lang{display:inline-flex;align-items:center;gap:0;padding:3px;border-radius:999px;border:1.5px solid currentColor;background:transparent;color:inherit;font:700 12px/1 system-ui,sans-serif;cursor:pointer;opacity:.85;transition:transform .35s cubic-bezier(.34,1.56,.64,1),opacity .2s;-webkit-tap-highlight-color:transparent;vertical-align:middle}' +
    '.sasa-lang:hover{transform:translateY(-1px) scale(1.04);opacity:1}.sasa-lang:active{transform:scale(.94)}' +
    '.sasa-lang span{padding:5px 9px;border-radius:999px;letter-spacing:.04em}' +
    '.sasa-lang span.on{background:currentColor}.sasa-lang span.on b{color:var(--lang-on,#fff)}' +
    '.sasa-lang b{font:inherit}' +
    '.sasa-lang.float{position:fixed;top:max(10px,env(safe-area-inset-top));right:10px;z-index:9998;background:rgba(255,255,255,.88);color:#2f2620;border-color:rgba(47,38,32,.35)}';
  (document.head || root).appendChild(st);
  setTimeout(function () { root.classList.remove('i18n-wait'); }, 1500);

  var ATTRS = ['alt', 'placeholder', 'aria-label', 'title'];
  function tr(s) {
    var k = s.trim();
    if (!k || !Object.prototype.hasOwnProperty.call(dict, k)) return null;
    return s.replace(k, dict[k]);
  }
  function walk(rootEl) {
    var w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(function (node) {
      var p = node.parentElement;
      if (!p || p.closest('script,style,[data-no-i18n]')) return;
      var v = tr(node.nodeValue); if (v != null) node.nodeValue = v;
    });
    rootEl.querySelectorAll('*').forEach(function (e) {
      ATTRS.forEach(function (a) { var v = e.getAttribute(a); if (v) { var x = tr(v); if (x != null) e.setAttribute(a, x); } });
    });
  }
  function apply() {
    if (lang === 'en') {
      var tt = tr(document.title); if (tt != null) document.title = tt;
      if (document.body) walk(document.body);
    }
    mountToggle();
    root.classList.remove('i18n-wait');
  }

  function setLang(l) {
    try { localStorage.setItem(KEY, l); } catch (e) {}
    var u = new URL(location.href); u.searchParams.delete('lang');
    if (u.href !== location.href) location.replace(u.href); else location.reload();
  }
  function mountToggle() {
    if (document.querySelector('.sasa-lang') || root.hasAttribute('data-i18n-off') || window.self !== window.top) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'sasa-lang'; b.setAttribute('data-no-i18n', '');
    b.setAttribute('aria-label', lang === 'en' ? '切換成中文' : 'Switch to English');
    // data-i18n-compact：小圓鈕，只寫要切過去的語言（給全螢幕頁用）
    if (root.hasAttribute('data-i18n-compact')) { b.classList.add('compact'); b.innerHTML = '<b>' + (lang === 'en' ? '中' : 'EN') + '</b>'; }
    else b.innerHTML = '<span class="' + (lang === 'zh' ? 'on' : '') + '"><b>中</b></span><span class="' + (lang === 'en' ? 'on' : '') + '"><b>EN</b></span>';
    b.addEventListener('click', function () { setLang(lang === 'en' ? 'zh' : 'en'); });
    var sel = root.getAttribute('data-i18n-slot');
    var slot = (sel && document.querySelector(sel)) || document.querySelector('body > header');
    if (slot) slot.appendChild(b); else { b.classList.add('float'); document.body.appendChild(b); }
  }

  window.SasaI18n = {
    get lang() { return lang; },
    add: function (o) { for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) dict[k] = o[k]; },
    t: function (zh, en) { return lang === 'en' ? en : zh; },
    set: setLang,
    _walk: walk
  };
  // 文件解析完、模組程式（會放使用者內容）執行之前翻譯
  if (document.readyState === 'loading') {
    document.addEventListener('readystatechange', function f() {
      if (document.readyState !== 'loading') { document.removeEventListener('readystatechange', f); apply(); }
    });
  } else apply();
})();
