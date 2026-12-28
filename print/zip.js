// 只存不壓的 ZIP（PDF 本身已壓縮過）
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(files, d = new Date()) {
  const out = [], dir = []; let off = 0;
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), data = typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data, crc = crc32(data);
    const common = [[20, 2], [0x800, 2], [0, 2], [time, 2], [date, 2], [crc, 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    out.push(pack([[0x04034b50, 4], ...common]), name, data);
    dir.push(pack([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [off, 4]]), name);
    off += 30 + name.length + data.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0);
  return new Blob([...out, ...dir, pack([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [off, 4], [0, 2]])], { type: 'application/zip' });
}
function pack(v) { const b = new Uint8Array(v.reduce((s, x) => s + x[1], 0)), dv = new DataView(b.buffer); let o = 0; for (const [n, k] of v) { k === 4 ? dv.setUint32(o, n, true) : dv.setUint16(o, n, true); o += k; } return b; }
