// 每棟街屋長什麼樣（牆色、窗框、招牌、店面種類）：近處的立體零件（streetkit.js）和遠處的貼圖外牆（citymesh.js）都問這裡，兩邊才會一致。
import { rng } from './util.js';
import { shopKindOf } from './textures.js';

// 整條街的顏色：磚紅、陶土、杏、米白為主，偶爾一棟淡綠或灰藍。citydata 的 wall 欄位留給規則資料，不改。
const PALETTE = ['#d58a68', '#dc9c74', '#e8b88c', '#f2d8b0', '#f7e9cf', '#cd7a5e', '#ebc5a0', '#e2ae88', '#f4e2c2', '#c3cfb8', '#bfcacd'];
// 高樓面積大，用冷灰藍會把整條街切成兩座城市，一律換成暖色
const COOL = new Set(['#c3cfb8', '#bfcacd']), TOWER = ['#e2ae88', '#ebc5a0', '#d99f7c'];
const TRIMS = ['#f6ead2', '#f1dfc0', '#8a4f3a'];
const FRAMES = ['#5b3d30', '#6b4634', '#f3ead8', '#4f6b5c'];
const AWNINGS = ['#d9583f', '#3f78a8', '#4f9a72', '#e0a03a', '#b8483f'];
// 每棟的外觀（顏色、窗框、招牌）由街屋順序決定，每次載入都一樣
export function lotStyle(city, i) {
  const r = rng(city.cfg.seed * 3 + i * 7919 + 17); r(); r();
  let wall = r.pick(PALETTE); if (city.lots[i].floors > 5 && COOL.has(wall)) wall = TOWER[i % TOWER.length];
  return { r, wall, trim: r.pick(TRIMS), frame: r.pick(FRAMES), awning: r.pick(AWNINGS), cage: r() < 0.36, balcony: r() < 0.24, hasAwning: r() < 0.46, hood: r() < 0.6 };
}
export const shopKind = (city, i) => shopKindOf(city.lots[i].sign, i);
