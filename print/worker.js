// 重的計算放在背景，畫面不會卡
import * as E from './engine.js?v=1';
const get = (f) => fetch(new URL(f, import.meta.url)).then((r) => { if (!r.ok) throw new Error('讀不到 ' + f); return r.arrayBuffer(); });
const ready = Promise.all([get('rgb2cmyk33.bin'), get('cmyk2rgb17.bin')]).then(([rgb2cmyk, cmyk2rgb]) => E.initEngine({ rgb2cmyk, cmyk2rgb }));
let img = null;
self.onmessage = async ({ data: m }) => {
  try {
    await ready;
    let r;
    if (m.do === 'load') { img = m.img; r = true; }
    if (m.do === 'inspect') {
      const report = E.inspect(img, m.size, m.fit), W = m.size.w + 2 * m.size.bleed, H = m.size.h + 2 * m.size.bleed;
      const page = E.layout(E.onWhite(img), m.size, m.fit, 1100 / Math.max(W, H) * 25.4), pr = E.proof(page);
      r = { report, page: { data: page.data, w: page.w, h: page.h }, proof: pr };
    }
    if (m.do === 'make') { r = await E.make(img, m.opt); delete r.shapes; if (r.page) r.page = null; }
    self.postMessage({ id: m.id, r });
  } catch (e) { self.postMessage({ id: m.id, err: String((e && e.message) || e) }); }
};
