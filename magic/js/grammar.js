// 魔法陣的語法：一筆一筆往下走。每張陣圖都不是另一張的開頭，所以畫完馬上放，不用等。
export function makeGrammar(sigils, shapesOf) {
  let known = new Set(['bolt']);
  const starts = (seq, s) => seq.length <= s.length && seq.every((x, i) => s[i] === x);
  const nexts = (seq, set) => { const m = {}; for (const g of sigils) if (set(g) && g.seq.length > seq.length && starts(seq, g.seq)) (m[g.seq[seq.length]] ||= []).push(g); return m; };
  return {
    bolt: sigils[0],
    know(ids) { known = new Set(ids); known.add('bolt'); },
    // seq：已經畫好的形狀。回傳 { type: 'cast'|'step'|'locked'|'no', shape, sigil, p }
    read(seq, stroke, len) {
      const p = shapesOf(stroke), can = nexts(seq, (g) => known.has(g.id)), all = nexts(seq, () => true);
      const top = (m) => Object.keys(m).map((k) => [k, p[k]]).sort((a, b) => b[1] - a[1])[0];
      const a = top(can), b = top(all), full = Object.entries(p).sort((x, y) => y[1] - x[1])[0];
      if (!seq.length) {
        // 很短、很直的一揮就是光彈
        if (len < 34) return { type: 'cast', shape: 'line', sigil: sigils[0], p: 1 };
        if (b && b[0] !== 'line' && !can[b[0]] && b[1] > 0.8) return { type: 'locked', shape: b[0], sigil: all[b[0]][0], p: b[1] };
        if (!a || a[1] < 0.3) return { type: 'cast', shape: null, sigil: sigils[0], p: 0 };
      } else {
        if (!a) return { type: 'no', p: 0 };
        if (b && !can[b[0]] && b[1] > 0.75) return { type: 'locked', shape: b[0], sigil: all[b[0]][0], p: b[1] };
        // 圈圈裡面只比「可能的下一筆」，所以門檻可以寬一點
        const sum = Object.keys(can).reduce((t, k) => t + p[k], 0);
        if (a[1] < 0.04 || (a[1] / sum < 0.55) || (full[0] === 'none' && a[1] < 0.12)) return { type: 'no', p: a[1] };
      }
      const s = seq.concat(a[0]), done = can[a[0]].find((g) => g.seq.length === s.length);
      return done ? { type: 'cast', shape: a[0], sigil: done, p: a[1] } : { type: 'step', shape: a[0], seq: s, p: a[1] };
    },
    options: (seq) => Object.entries(nexts(seq, (g) => known.has(g.id))),
  };
}
