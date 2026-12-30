// 아주 작은 ZIP(압축 없음). 사진은 이미 압축돼 있어서 묶기만 한다. zip([{name, blob}]) → Blob, unzip(File) → Map(이름 → Blob)
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc32 = u8 => { let c = ~0; for (let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const rec = (size, fn) => { const v = new DataView(new ArrayBuffer(size)); fn((o, x) => v.setUint16(o, x, true), (o, x) => v.setUint32(o, x, true)); return new Uint8Array(v.buffer); };
export async function zip(files, onStep) {
  const parts = [], central = [], now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate(); let at = 0, i = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), blob = typeof f.blob === 'function' ? await f.blob() : f.blob; onStep?.(++i, files.length); if (!blob) continue;
    const crc = crc32(new Uint8Array(await blob.arrayBuffer())), n = blob.size;
    parts.push(rec(30, (w, d) => { d(0, 0x04034b50); w(4, 20); w(6, 0x800); w(10, time); w(12, date); d(14, crc); d(18, n); d(22, n); w(26, name.length); }), name, blob);
    central.push(rec(46, (w, d) => { d(0, 0x02014b50); w(4, 20); w(6, 20); w(8, 0x800); w(12, time); w(14, date); d(16, crc); d(20, n); d(24, n); w(28, name.length); d(42, at); }), name); at += 30 + name.length + n;
    if (at > 3.9e9) throw new Error('묶음이 너무 커');
  }
  const size = central.reduce((s, p) => s + p.length, 0), count = central.length / 2;
  return new Blob([...parts, ...central, rec(22, (w, d) => { d(0, 0x06054b50); w(8, count); w(10, count); d(12, size); d(16, at); })], { type: 'application/zip' });
}
export async function unzip(file) {
  const tail = new DataView(await file.slice(-65558).arrayBuffer()); let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ZIP 파일이 아니야'); const n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
  const c = new DataView(await file.slice(start, start + size).arrayBuffer()), out = new Map(); let p = 0;
  for (let i = 0; i < n; i++) {
    if (c.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP이 깨졌어'); const method = c.getUint16(p + 10, true), crc = c.getUint32(p + 16, true), cs = c.getUint32(p + 20, true), nl = c.getUint16(p + 28, true), skip = c.getUint16(p + 30, true) + c.getUint16(p + 32, true), at = c.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(c.buffer, p + 46, nl)); p += 46 + nl + skip; if (name.endsWith('/')) continue;
    const lh = new DataView(await file.slice(at, at + 30).arrayBuffer()), from = at + 30 + lh.getUint16(26, true) + lh.getUint16(28, true), raw = file.slice(from, from + cs);
    if (method !== 0 && method !== 8) throw new Error('못 여는 압축 방식'); // 다른 프로그램으로 다시 묶은 것도 연다
    const blob = method ? await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : raw;
    if (crc32(new Uint8Array(await blob.arrayBuffer())) !== crc) throw new Error(name + ' 파일이 깨졌어'); out.set(name, blob);
  }
  return out;
}
