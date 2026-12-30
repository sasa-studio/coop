// 劇情任務：照 data/story.json 一步一步走。只管「現在要做什麼、做到了沒」，不碰畫面。每個人各走各的，連線也一樣。
export function createStory(D, h) {
  const S = D.story; h.q ||= { c: 0, s: 0, n: 0, done: [], v: 2 }; if (!h.q.v) { h.q.v = 2; if (h.q.c > 1) Object.assign(h.q, { c: 2, s: 0, n: 0, got: {} }); } // v1 走完兩章的存檔，接到第三章
  h.nodes ||= {}; h.way ||= { w0: 1 }; h.shards ||= {};
  const chap = () => S.chapters[h.q.c], step = () => chap() && chap().steps[h.q.s], node = (id) => S.nodes.find((n) => n.id === id);
  const npcFace = (n) => (n.f !== h.face ? n.f : n.alt), npc = (id) => S.npcs.find((n) => n.id === id);
  const count = (s) => (s.t === 'node' ? s.ids.filter((id) => h.nodes[id]).length : s.t === 'pick' ? Object.keys(h.q.got || {}).length : h.q.n), need = (s) => (s.t === 'node' ? s.ids.length : s.t === 'pick' ? s.items.length : s.n || 1);
  function next() { const s = step(), out = { give: s.give, end: s.end && chap() }; if (s.end) h.q.done.push(chap().id); h.q.s++; h.q.n = 0; h.q.got = {}; if (h.q.s >= chap().steps.length) { h.q.c++; h.q.s = 0; out.start = chap(); } return out; }
  // 村民會跟著故事搬家：only 只在這幾章出現，gone 這幾章不在
  const here = (n) => (!n.only || n.only.includes(h.q.c)) && !(n.gone && n.gone.includes(h.q.c));
  return {
    here,    chap, step, npc, npcFace, count, need, next, node, done: (id) => h.q.done.includes(id), cleared: (ri) => S.chapters.some((c) => c.ri === ri && h.q.done.includes(c.id)),
    // 事件進來，回傳這一步是不是完成了
    on(type, v) {
      const s = step(); if (!s) return false;
      if (type === 'kill') { if (s.t === 'kill') h.q.n++; if (s.t === 'guard' && v.x !== undefined && (v.guest || Math.hypot(v.x - s.x, v.y - s.y) < s.r + 200)) h.q.n++; if (s.t === 'elite' && v.elite && (s.ri === undefined || v.ri === s.ri)) h.q.n++; if (s.t === 'lord' && v.kind === s.id) h.q.n++; }
      if (type === 'cast' && s.t === 'cast' && v === s.id) h.q.n = 1;
      if (type === 'pick' && s.t === 'pick') (h.q.got ||= {})[v] = 1;
      return s.t !== 'talk' && count(s) >= need(s);
    },
    // 對的屬性放在機關旁邊就會啟動。gate：輪到那一步才會動；order：要照順序，錯了全部重來
    trigger(elem, x, y) { for (const n of S.nodes) if (!h.nodes[n.id] && n.need === elem && Math.hypot(n.x - x, n.y - y) < 190) { const s = step(), on = s && s.t === 'node' && s.ids.includes(n.id); if (n.gate && !on) continue; if (on && s.order && s.ids.find((i) => !h.nodes[i]) !== n.id) { for (const i of s.ids) delete h.nodes[i]; return { ...n, wrong: true }; } h.nodes[n.id] = 1; return n; } return null; },
    where(p) { const s = step(); if (!s) return null; const near = (L) => L.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; if (s.t === 'talk') return npc(s.at); if (s.t === 'guard') return { x: s.x, y: s.y + 60 }; if (s.t === 'node') return s.order ? node(s.ids.find((i) => !h.nodes[i])) : near(s.ids.filter((i) => !h.nodes[i]).map(node)); if (s.t === 'pick') return near(s.items.map(([x, y], i) => ({ x, y, i })).filter((q) => !(h.q.got || {})[q.i])); return null; },
  };
}
