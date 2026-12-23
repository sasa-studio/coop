// 下載版網頁檔：把看卡頁（HTML＋CSS＋JS＋貼紙圖）和卡片內容、照片包成「一個」HTML 檔。
// 全部在瀏覽器裡組，照片和內容都不會上傳。打開檔案不需要我們的網站（字型連得到網路時會更好看）。
import { STICKERS } from './lib.js?v=20261223b';

const V = '20261223b';   // 跟 view.js、maker.js 裡 import 的 ?v= 一起改
const MODS = ['lib', 'art', 'secret', 'view']; // 依相依順序

// 把一個 ES module 包成 IIFE：import 換成從前面模組取值，export 收成回傳物件
export function wrapModule(name, code) {
  const imports = [];
  // import 的檔名後面可以帶 ?v=版本號（瀏覽器快取用），打包時一律忽略
  code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*'\.\/(\w+)\.js(?:\?[^']*)?';\s*$/gm, (_, names, from) => { imports.push(`const {${names}} = __${from};`); return ''; });
  code = code.replace(/await import\('\.\/(\w+)\.js(?:\?[^']*)?'\)/g, (_, from) => `__${from}`);
  const names = [...code.matchAll(/^export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  code = code.replace(/^export\s+/gm, '');
  if (/^\s*(import|export)\b/m.test(code)) throw new Error(`${name}.js 有打包不支援的 import/export 寫法`);
  return `const __${name} = (() => {\n${imports.join('\n')}\n${code}\nreturn { ${names.join(', ')} };\n})();`;
}

const blobToData = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// d：卡片編碼字串（encode() 的結果）；sticker：貼紙 id；photos：dataURL 陣列；base：網站 card/ 的網址
// lang：'en' 時檔案預設英文介面（對方仍可按「中／EN」切換）
export async function buildHtml({ d, sticker, photos = [], base = new URL('./', location.href).href, lang = 'zh' }) {
  const get = async (f) => { const r = await fetch(new URL(`${f}?v=${V}`, base)); if (!r.ok) throw new Error(f); return r.text(); };
  const [html, css, i18n, en, ...codes] = await Promise.all(['view.html', 'view.css', '../js/i18n.js', 'en.js', ...MODS.map((m) => `${m}.js`)].map(get));
  const def = lang === 'en' ? 'en' : 'zh';
  const i18nCode = i18n.replace(": (saved === 'en' || saved === 'zh' ? saved : 'zh');", `: (saved === 'en' || saved === 'zh' ? saved : '${def}');`);
  if (def === 'en' && i18nCode === i18n) throw new Error('i18n 預設語言替換失敗');
  const inl = (c) => `<script>\n${c.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  const art = {};
  if (sticker && STICKERS.some((s) => s.id === sticker)) {
    const r = await fetch(new URL(`art/${sticker}.webp`, base));
    if (r.ok) art[sticker] = await blobToData(await r.blob());
  }
  const bundle = MODS.map((m, i) => wrapModule(m, codes[i])).join('\n\n');
  const data = `window.__SASA_CARD = ${safeJson({ d, photos })};\nwindow.__SASA_ART = ${safeJson(art)};`;
  const out = html
    .replace(/<link rel="stylesheet" href="view\.css[^"]*">/, () => `<style>\n${css}\n</style>`)
    .replace(/<script src="\.\.\/js\/i18n\.js[^"]*"><\/script>/, () => inl(i18nCode))
    .replace(/<script src="en\.js[^"]*"><\/script>/, () => inl(en))
    .replace(/<script type="module" src="view\.js[^"]*"><\/script>/, () => `<script>\n${data}\n</script>\n<script type="module">\n${bundle.replace(/<\/script/gi, '<\\/script')}\n</script>`)
    .replace('<meta name="robots" content="noindex">', '<meta name="robots" content="noindex">\n<meta name="generator" content="沙漏工作室電子賀卡 https://sasa-games.web.app/card/">');
  if (out.includes('src="view.js') || out.includes('src="en.js?v=') || out.includes('i18n.js?v=') || !out.includes('__SASA_CARD')) throw new Error('打包失敗');
  return out;
}

// 照片：縮到長邊 1280px、轉 JPEG，避免檔案太大（一張約 100～250KB）
export async function shrinkPhoto(file, max = 1280) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
  return c.toDataURL('image/jpeg', 0.82);
}
