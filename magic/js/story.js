// 劇情任務：照 data/story.json 一步一步走。只管「現在要做什麼、做到了沒」，不碰畫面。每個人各走各的，連線也一樣。
export function createStory(D, h) {
  const S = D.story; h.q ||= { c: 0, s: 0, n: 0, done: [] }; h.nodes ||= {}; h.way ||= { w0: 1 }; h.shards ||= {};
  const chap = () => S.chapters[h.q.c], step = () => chap() && chap().steps[h.q.s], node = (id) => S.nodes.find((n) => n.id === id);
  const npcFace = (n) => (n.f !== h.face ? n.f : n.alt), npc = (id) => S.npcs.find((n) => n.id === id);
  const count = (s) => (s.t === 'node' ? s.ids.filter((id) => h.nodes[id]).length : s.t === 'pick' ? Object.keys(h.q.got || {}).length : h.q.n), need = (s) => (s.t === 'node' ? s.ids.length : s.t === 'pick' ? s.items.length : s.n || 1);
  function next() { const s = step(), out = { give: s.give, end: s.end && chap() }; if (s.end) h.q.done.push(chap().id); h.q.s++; h.q.n = 0; h.q.got = {}; if (h.q.s >= chap().steps.length) { h.q.c++; h.q.s = 0; out.start = chap(); } return out; }
  return {
    chap, step, npc, npcFace, count, need, next, node, done: (id) => h.q.done.includes(id), cleared: (ri) => S.chapters.some((c) => c.ri === ri && h.q.done.includes(c.id)),
    // 事件進來，回傳這一步是不是完成了
    on(type, v) {
      const s = step(); if (!s) return false;
      if (type === 'kill') { if (s.t === 'kill') h.q.n++; if (s.t === 'elite' && v.elite && (s.ri === undefined || v.ri === s.ri)) h.q.n++; if (s.t === 'lord' && v.kind === s.id) h.q.n++; }
      if (type === 'cast' && s.t === 'cast' && v === s.id) h.q.n = 1;
      if (type === 'pick' && s.t === 'pick') (h.q.got ||= {})[v] = 1;
      return s.t !== 'talk' && count(s) >= need(s);
    },
    // 火屬性或風屬性的陣放在機關旁邊就會啟動
    trigger(elem, x, y) { for (const n of S.nodes) if (!h.nodes[n.id] && n.need === elem && Math.hypot(n.x - x, n.y - y) < 190) { h.nodes[n.id] = 1; return n; } return null; },
    where(p) { const s = step(); if (!s) return null; const near = (L) => L.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; if (s.t === 'talk') return npc(s.at); if (s.t === 'node') return near(s.ids.filter((i) => !h.nodes[i]).map(node)); if (s.t === 'pick') return near(s.items.map(([x, y], i) => ({ x, y, i })).filter((q) => !(h.q.got || {})[q.i])); return null; },
  };
}
