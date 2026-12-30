// 第一次來的人卡在哪：只記人數、不記是誰，也不記手指軌跡。代號 rt＋m 手機／d 電腦＋步驟，每支裝置只在第一次來時記。
// v 進站、load5 五秒內能玩、play 開始、ring15 十五秒內畫成圈、ring 畫成圈、hit30 三十秒內打回去、hit 打回去、
// t60 玩滿 60 秒、t180 玩滿 180 秒或已打贏、again 第二局玩了 10 秒；tap3 只會點沒畫圈、miss3 畫了 3 次還沒打回去；q11～q38 試玩問卷第幾題第幾個選項。
export function makeFunnel({ send, mobile, fresh }) {
  const did = new Set(), P = `rt${mobile ? 'm' : 'd'}`, go = (k) => { if (did.has(k)) return; did.add(k); send(P + k); };
  let runs = 0, t = 0, t2 = 0, taps = 0, tries = 0; if (fresh) go('v');
  const on = (f) => (...a) => { if (fresh) f(...a); };
  return {
    did, get fresh() { return fresh; },
    ready: on((ms) => { if (ms <= 5000) go('load5'); }),
    start: on(() => { runs++; go('play'); }),
    tick: on((dt) => { if (!runs) return; t += dt; if (runs > 1 && (t2 += dt) >= 10) go('again'); if (t >= 60) go('t60'); if (t >= 180) go('t180'); }),
    stroke: on((kind) => { if (kind === 'loop') { if (t <= 15) go('ring15'); go('ring'); } if (!did.has('ring') && kind === 'tap' && ++taps >= 3) go('tap3'); if (!did.has('hit') && kind !== 'tap' && ++tries >= 3) go('miss3'); }),
    hit: on(() => { if (t <= 30) go('hit30'); go('hit'); }),
    win: on(() => go('t180')),
    answer: (q, a) => go(`q${q}${a}`),
  };
}
export const ASK = [
  ['第一次看到大王時，你多久才知道該怎麼打牠？', ['一看就懂', '試了幾下就懂', '玩了一陣子才懂', '到最後還是不太懂']],
  ['如果只能改一個地方，你最希望我們改什麼？', ['載入太久或會卡', '不知道該做什麼', '畫圈常常不成功', '手指或特效擋住畫面', '太難，常常來不及', '太簡單或太重複', '一場打太久', '沒有特別想改的']],
  ['明天有五分鐘空檔，你會想再打開這款遊戲嗎？', ['會，想看下一位大王', '會，想把這關打得更好', '有人找我玩才會', '還不確定', '不會，玩一次就夠了']],
];
