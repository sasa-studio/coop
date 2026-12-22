// 店家台詞、客人留言、手機推播、颱風互助任務（文案：GPT 寫在 data/text.json，Claude 驗收）
// 純邏輯，不碰畫面，node 可測。

// 颱風互助任務：pick／drop 是店家招牌種類；'沙包站' 用任一家店當沙包站；drop 'home' = 隨機一般住家
// oneStop：到了取餐點就算完成（最後一趟「換你收餐」）
// hold：停在店門口扶住 N 秒（風會推車，要穩住）；fragile：撞一下掉 3 倍完整度；pickSign：去非餐飲的店（如洗衣店）拿
export const TASK_ROUTES = {
  '幫阿寬收雞排招牌': { pick: '雞排', oneStop: true, hold: 3, phase: 'pre' },
  '幫老三找個窗位': { pick: '鹽酥雞', drop: 'home', to: '室內窗邊', fragile: true },
  '替芝麻鋪張小床': { pick: '便當', drop: 'home', cat: '芝麻', item: '乾毛巾' },   // 送到街貓芝麻的位置（main.js 換座標）
  '幫雨衣找個家': { pick: '洗衣店', pickSign: true, drop: '豆花', heavy: true, item: '曬衣架' },
  '給守夜的兩碗熱湯': { pick: '魚丸湯', drop: 'home', to: '港邊值班室' },
  '替阿修借條充電線': { pick: '早餐店', drop: '咖啡' },
  '把沙包留給最後一家': { pick: '沙包站', drop: '麵包店', heavy: true },
  '找回畫眼鏡的那杯': { pick: '珍珠奶茶', drop: 'home', to: '夜班警衛室' },
  '多送一雙筷子': { pick: '滷肉飯', drop: 'home' },
  '這一趟換你收餐': { pick: '早餐店', oneStop: true, phase: 'after' },
};

export class Story {
  constructor(text) {
    this.text = text;
    this.byType = new Map(text.shopLines.map((s) => [s.type, s]));
    this.done = new Set();   // 這一場做過的互助任務
    this.pushed = new Set();
  }
  shop(type) { return this.byType.get(type) || null; }
  // 接單時店家說的話
  acceptLine(type, weatherId) {
    const s = this.shop(type); if (!s) return null;
    return `${s.name}｜${weatherId === 'typhoon' || weatherId === 'pre' ? s.typhoon : s.accept}`;
  }
  pickupLine(type) { const s = this.shop(type); return s ? `${s.name}｜${s.pickup}` : null; }
  thanksLine(type) { const s = this.shop(type); return s ? `${s.name}｜${s.thanks}` : null; }
  customerLine(onTime, weatherId, rnd) {
    const C = this.text.customerLines;
    const list = weatherId === 'typhoon' || weatherId === 'pre' ? C.typhoon : onTime ? C.onTime : C.late;
    return list[Math.floor(rnd() * list.length)];
  }
  // 推播：pushes 依序每 3 則一輪（天氣、店家、警察），第 k 輪對應第 k 段天氣；最後一段多一輪
  pushFor(phaseIndex, k, slot) {
    const P = this.text.pushes, round = Math.min(phaseIndex + k, Math.floor(P.length / 3) - 1);
    const key = `${round}:${slot}`;
    if (this.pushed.has(key)) return null;
    const p = P.filter((x) => x.type === slot)[round];
    if (!p) return null;
    this.pushed.add(key);
    return p.text;
  }
  // 下一個可以接的互助任務（店家種類要在這座城裡找得到）
  nextTask(weatherId, shopTypes, signTypes = shopTypes) {
    for (const t of this.text.typhoonTasks) {
      const r = TASK_ROUTES[t.title];
      if (!r || this.done.has(t.title)) continue;
      if ((r.phase || 'typhoon') !== weatherId) continue;
      if (r.pick !== '沙包站' && !(r.pickSign ? signTypes : shopTypes).has(r.pick)) continue;
      if (r.drop && r.drop !== 'home' && !shopTypes.has(r.drop)) continue;
      return { ...t, ...r };
    }
    return null;
  }
}
