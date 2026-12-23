// 祕密內容：在瀏覽器裡用密碼加密，密文放在網址 # 後面。
// 伺服器（Firebase 託管）只送出靜態網頁，收不到密文，也從來沒有密碼。
// 演算法：PBKDF2-SHA256（60 萬次）把密碼變成 256 位元金鑰 → AES-GCM 加密（附驗證，改一個字就解不開）。
// 格式：版本 1 byte | salt 16 bytes | iv 12 bytes | 密文＋驗證碼，整串 base64url。
import { b64u } from './lib.js?v=20261223a';

export const ITER = 600000;
export const SECRET_MAX = 300;   // 祕密內容最多字數
export const PW_MIN = 4;         // 密碼最短長度
const te = new TextEncoder();

async function deriveKey(pw, salt, usage) {
  const base = await crypto.subtle.importKey('raw', te.encode(String(pw).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

export async function seal(text, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pw, salt, 'encrypt');
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(String(text).slice(0, SECRET_MAX))));
  const out = new Uint8Array(1 + 16 + 12 + ct.length);
  out[0] = 1; out.set(salt, 1); out.set(iv, 17); out.set(ct, 29);
  return b64u.enc(out);
}

// 密碼錯或內容被改過都回傳 null（不分辨是哪一種，避免給猜密碼的人線索）
export async function unseal(str, pw) {
  try {
    const b = b64u.dec(str);
    if (b[0] !== 1 || b.length < 29 + 16) return null;
    const key = await deriveKey(pw, b.slice(1, 17), 'decrypt');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(17, 29) }, key, b.slice(29));
    return new TextDecoder().decode(pt);
  } catch { return null; }
}
