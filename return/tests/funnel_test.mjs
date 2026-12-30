// 第一次來的人的計數：該記的記一次、不該記的不記，代號符合資料庫規則（小寫英數、最多 16 字）
import { makeFunnel, ASK } from '../js/funnel.js';
let bad = 0; const eq = (a, b, m) => { if (String(a) !== String(b)) { bad++; console.log('✗', m, '→', String(a)); } };
const mk = (o = {}) => { const got = [], f = makeFunnel({ send: (c) => got.push(c), mobile: true, fresh: true, ...o }); return [f, got]; };
{ const [f, g] = mk(); f.ready(1200); f.start(); f.tick(5); f.stroke('loop'); f.hit(); f.hit(); f.tick(56); f.win(); f.start(); f.tick(11); eq(g, ['rtmv', 'rtmload5', 'rtmplay', 'rtmring15', 'rtmring', 'rtmhit30', 'rtmhit', 'rtmt60', 'rtmt180', 'rtmagain'], '順利的玩家'); }
{ const [f, g] = mk({ mobile: false }); f.ready(9000); f.start(); for (let i = 0; i < 4; i++) f.stroke('tap'); f.tick(16); f.stroke('loop'); f.stroke('line'); f.stroke('loop'); f.tick(20); f.hit(); eq(g, ['rtdv', 'rtdplay', 'rtdtap3', 'rtdring', 'rtdmiss3', 'rtdhit'], '卡住的玩家'); }
{ const [f, g] = mk({ fresh: false }); f.ready(1); f.start(); f.tick(200); f.stroke('loop'); f.hit(); f.win(); eq(g, [], '回頭客不算第一次'); }
{ const [f, g] = mk({ fresh: false }); ASK.forEach((q, i) => q[1].forEach((_, k) => f.answer(i + 1, k + 1))); eq(g.every((c) => /^[a-z0-9]{1,16}$/.test(c)) && g.length === 17, true, '問卷代號'); }
console.log(bad ? `第一次來的計數：${bad} 項沒過` : '第一次來的計數：全部通過'); process.exit(bad ? 1 : 0);
