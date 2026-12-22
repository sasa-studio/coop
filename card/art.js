// 賀卡用的小插圖（程式畫的向量圖，不用 AI 圖）：場合圖示與版型縮圖。
// 只會塞我們自己的色票（lib.js 的 OCCASIONS），不塞使用者輸入，所以可以用 innerHTML。

export function motif(id, c) {
  const a = c.accent, b = c.accent2, p = c.paper, k = c.ink;
  switch (id) {
    case 'bday': // 三顆氣球
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><g stroke="${k}" stroke-width="1.4" fill="none" opacity=".6"><path d="M30 58 Q34 80 48 104"/><path d="M52 50 Q50 78 48 104"/><path d="M72 60 Q64 82 48 104"/></g>
        <ellipse cx="30" cy="38" rx="17" ry="21" fill="${b}"/><ellipse cx="72" cy="40" rx="16" ry="20" fill="${p}" opacity=".95"/><ellipse cx="52" cy="28" rx="18" ry="22" fill="${a === p ? b : '#fff'}" opacity=".9"/>
        <path d="M24 28 q3-8 10-10" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".6"/></svg>`;
    case 'xmas': // 樹＋星
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M50 14 L76 52 H62 L84 82 H16 L38 52 H24 Z" fill="${p}" opacity=".95"/><rect x="44" y="82" width="12" height="16" rx="2" fill="${b}"/>
        <path d="M50 3 l3.5 7.5 8 .8 -6 5.4 1.8 8 -7.3-4.2 -7.3 4.2 1.8-8 -6-5.4 8-.8z" fill="${b}"/><g fill="${b}"><circle cx="40" cy="64" r="3"/><circle cx="60" cy="70" r="3"/><circle cx="52" cy="44" r="2.6"/></g></svg>`;
    case 'newyear': // 斗方「春」
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><rect x="22" y="27" width="56" height="56" transform="rotate(45 50 55)" fill="${p}" rx="3"/><rect x="27" y="32" width="46" height="46" transform="rotate(45 50 55)" fill="none" stroke="${b}" stroke-width="2"/>
        <text x="50" y="68" text-anchor="middle" font-size="36" font-weight="900" fill="${a}" font-family="Noto Serif TC, serif">春</text></svg>`;
    case 'thanks': // 一朵花
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M50 60 Q48 86 52 104" stroke="${p}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M51 86 q14-12 24-6 q-12 12-24 6z" fill="${p}"/>
        <g fill="${p}">${[0, 72, 144, 216, 288].map((r) => `<ellipse cx="50" cy="26" rx="11" ry="16" transform="rotate(${r} 50 44)"/>`).join('')}</g><circle cx="50" cy="44" r="9" fill="${b}"/></svg>`;
    case 'valentine': // 兩顆心＋一支箭
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M40 84 C14 66 8 50 13 38 C18 25 35 24 40 37 C45 24 62 25 67 38 C72 50 66 66 40 84Z" fill="${p}"/><path d="M64 74 C46 62 42 51 45 43 C49 34 60 33 64 42 C68 33 79 34 83 43 C86 51 82 62 64 74Z" fill="${b}"/>
        <path d="M10 70 L88 30" stroke="${p}" stroke-width="3" stroke-linecap="round"/><path d="M88 30 l-9 0 4 7z" fill="${p}"/><path d="M10 70 l-2-8 M10 70 l-8-1" stroke="${p}" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'love': // 愛心
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M50 92 C18 70 10 52 16 38 C22 22 42 20 50 36 C58 20 78 22 84 38 C90 52 82 70 50 92Z" fill="${p}"/><path d="M28 38 q4-9 13-9" stroke="${b}" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`;
    case 'sorry': // 雲後面探出一點太陽
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><circle cx="64" cy="42" r="17" fill="${b}"/><g stroke="${b}" stroke-width="3" stroke-linecap="round">${[0, 45, 90, 135, 315].map((r) => `<path d="M64 16 v-7" transform="rotate(${r} 64 42)"/>`).join('')}</g>
        <path d="M22 78 a14 14 0 0 1 4-27 a18 18 0 0 1 34-4 a13 13 0 0 1 18 12 a11 11 0 0 1 -2 19z" fill="${p}"/></svg>`;
    case 'cheer': // 星星＋彩帶
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M50 12 l10 22 24 2.4 -18 16 5.4 23.6 -21.4-12.4 -21.4 12.4 5.4-23.6 -18-16 24-2.4z" fill="${p}"/><path d="M34 82 q-8 12 -18 14 M66 82 q8 12 18 14" stroke="${b}" stroke-width="5" stroke-linecap="round" fill="none"/></svg>`;
    default: // 一枝葉子
      return `<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M30 96 Q50 60 74 18" stroke="${p}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        ${[[44, 70, -40], [54, 54, 30], [62, 40, -40], [68, 28, 30], [38, 82, 30]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="5.5" transform="rotate(${r} ${x} ${y}) translate(${r < 0 ? -10 : 10} 0)" fill="${p}"/>`).join('')}</svg>`;
  }
}

// 版型縮圖（製作頁的版型卡用）
export function thumb(tid, c) {
  const en = !!(globalThis.SasaI18n && globalThis.SasaI18n.lang === 'en');
  const a = c.accent, b = c.accent2, p = c.paper, k = c.ink, bg = c.bg;
  const frame = (inner, sky) => `<svg viewBox="0 0 160 120" aria-hidden="true"><rect width="160" height="120" rx="12" fill="${sky || bg}"/>${inner}</svg>`;
  switch (tid) {
    case 'letter':
      return frame(`<rect x="36" y="30" width="88" height="62" rx="4" fill="${a}"/><rect x="44" y="18" width="72" height="50" rx="3" fill="${p}"/><path d="M50 30h50M50 38h40M50 46h46" stroke="${a}" stroke-width="2" opacity=".35"/>
        <path d="M36 92 L80 62 L124 92Z" fill="${a}" opacity=".85"/><path d="M36 30 L124 30 L124 34 L80 66 L36 34Z" fill="${a}" style="filter:brightness(.92)"/><circle cx="80" cy="64" r="9" fill="${b}"/>`);
    case 'fold':
      return frame(`<path d="M80 22 L128 26 L128 98 L80 94Z" fill="${p}"/><path d="M80 22 L40 30 L40 102 L80 94Z" fill="${a}"/><g transform="translate(46 40) scale(.32)">${motif('love', c).replace(/<\/?svg[^>]*>/g, '')}</g>
        <path d="M90 46h28M90 56h24M90 66h28" stroke="${k}" stroke-width="2" opacity=".3"/>`);
    case 'candle':
      return frame(`<ellipse cx="80" cy="100" rx="52" ry="8" fill="${k}" opacity=".12"/><rect x="38" y="62" width="84" height="36" rx="8" fill="${a}"/><path d="M38 70 q10 10 20 0 q10 10 21 0 q10 10 21 0 q11 10 22 0 v-6 h-84z" fill="${p}"/>
        ${[60, 80, 100].map((x) => `<rect x="${x - 3}" y="40" width="6" height="22" rx="2" fill="${b}"/><path d="M${x} 26 q6 8 0 13 q-6-5 0-13z" fill="#ffb53a"/>`).join('')}`);
    case 'scratch':
      return frame(`<rect x="26" y="20" width="108" height="80" rx="6" fill="${p}"/><path d="M38 40h70M38 54h84M38 68h60M38 82h74" stroke="${k}" stroke-width="3" opacity=".25"/>
        <path d="M26 20 H134 V58 Q110 72 98 52 Q84 86 64 60 Q46 84 26 70Z" fill="#c7c9cf"/><path d="M30 26 L60 26" stroke="#fff" stroke-width="3" opacity=".6"/>`);
    case 'stars': {
      const pts = [[80, 46], [96, 30], [114, 38], [114, 58], [80, 92], [46, 58], [46, 38], [64, 30]];
      return frame(`${[[20, 20], [140, 16], [30, 100], [134, 96], [150, 60], [12, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#fff" opacity=".7"/>`).join('')}
        <path d="M${pts.slice(0, 6).map((q) => q.join(' ')).join(' L')}" stroke="#ffe6a6" stroke-width="2" fill="none"/>${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === 6 ? 5 : 3.2}" fill="#fff6d8"/>`).join('')}`, '#1d2140');
    }
    case 'capsule':
      return frame(`<ellipse cx="80" cy="106" rx="30" ry="4" fill="${k}" opacity=".15"/><rect x="56" y="38" width="48" height="66" rx="8" fill="${p}" stroke="${k}" stroke-width="2.5"/>
        <path d="M57 52 H103 M57 92 H103" stroke="${b}" stroke-width="4"/><rect x="66" y="60" width="28" height="22" rx="3" fill="#fff" stroke="${k}" stroke-width="2"/><circle cx="80" cy="69" r="2.6" fill="${k}"/><path d="M78.6 70 h2.8 l1 7 h-4.8z" fill="${k}"/>
        <rect x="52" y="28" width="56" height="14" rx="5" fill="${a}" stroke="${k}" stroke-width="2.5"/><rect x="72" y="21" width="16" height="9" rx="3" fill="${b}" stroke="${k}" stroke-width="2.5"/>
        <rect x="112" y="16" width="38" height="22" rx="11" fill="${p}" stroke="${k}" stroke-width="2"/><text x="131" y="31.5" text-anchor="middle" font-size="11" font-weight="900" fill="${k}" font-family="system-ui">00:10</text>`);
    case 'story':
      return frame(`<rect x="52" y="10" width="56" height="100" rx="8" fill="${a}"/><g fill="#fff">${[0, 1, 2, 3].map((i) => `<rect x="${57 + i * 12.5}" y="15" width="10" height="2.4" rx="1.2" opacity="${i < 2 ? 1 : 0.45}"/>`).join('')}</g>
        <path d="M62 52h36M62 60h28M62 68h32" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><circle cx="102" cy="100" r="3" fill="#fff" opacity=".7"/>
        <rect x="30" y="22" width="16" height="78" rx="5" fill="${b}" opacity=".55"/><rect x="114" y="22" width="16" height="78" rx="5" fill="${k}" opacity=".35"/>`);
    case 'ticket':
      return frame(`<g transform="rotate(-6 80 60)"><rect x="28" y="30" width="104" height="58" rx="6" fill="#f4efe6"/><path d="M106 30 v58" stroke="#b9ad9c" stroke-width="1.6" stroke-dasharray="3 3"/>
        <text x="36" y="44" font-size="6" font-weight="900" fill="${k}" font-family="system-ui" letter-spacing="1">${en ? 'MEMORY LIVE' : '回憶演唱會'}</text><text x="36" y="66" font-size="${en ? 11 : 17}" font-weight="900" fill="${a}" font-family="Noto Serif TC, serif">${en ? 'ENCORE' : '安可'}</text>
        <g fill="${k}">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${111 + i * 2.4}" y="54" width="${i % 3 ? 1 : 1.8}" height="18"/>`).join('')}</g><rect x="36" y="74" width="52" height="5" rx="2.5" fill="${b}"/></g>`, '#1e1527');
    case 'delivery':
      return frame(`<rect x="48" y="24" width="66" height="84" rx="8" fill="${p}" stroke="${k}" stroke-width="2" transform="rotate(8 80 66)"/><rect x="44" y="18" width="70" height="88" rx="8" fill="#fffdf8" stroke="${k}" stroke-width="2.4" transform="rotate(-3 80 60)"/>
        <rect x="64" y="12" width="30" height="10" fill="${b}" opacity=".9" transform="rotate(-4 79 17)"/><text x="80" y="38" text-anchor="middle" font-size="5.4" font-weight="900" fill="${k}" font-family="system-ui" letter-spacing="1">${en ? 'DELIVERY' : '限時專送'}</text>
        <rect x="74" y="60" width="9" height="28" rx="2" fill="${b}"/><path d="M78.5 46 q5 7 0 12 q-5-5 0-12z" fill="#ffb53a"/><rect x="58" y="94" width="42" height="4" rx="2" fill="${a}" opacity=".5"/>`);
    case 'bouquet':
      return frame(`${[[56, 40, 0], [80, 30, 1], [104, 40, 0], [68, 54, 1], [92, 54, 0]].map(([x, y, j]) => `<path d="M80 96 Q${(x + 80) / 2} ${(y + 96) / 2 + 6} ${x} ${y}" stroke="#6f9a5a" stroke-width="2.4" fill="none"/>`).join('')}
        ${[[56, 40, 0], [80, 30, 1], [104, 40, 0], [68, 54, 1], [92, 54, 0]].map(([x, y, j]) => `<g transform="translate(${x} ${y})">${[0, 60, 120, 180, 240, 300].map((r) => `<ellipse cx="0" cy="-6" rx="4.6" ry="7" transform="rotate(${r})" fill="${j ? b : a}"/>`).join('')}<circle r="3.2" fill="#ffd36a"/></g>`).join('')}
        <path d="M60 78 L100 78 L86 112 L74 112Z" fill="#d9b48a"/><path d="M60 78 L80 92 L100 78" fill="none" stroke="#b98d62" stroke-width="1.6"/><path d="M72 96 q8 -6 16 0 q-8 6 -16 0z" fill="${a}"/>`);
    default: return frame('');
  }
}
