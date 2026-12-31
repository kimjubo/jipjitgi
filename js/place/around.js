// 땅 둘레의 실제 건물. 오버추어 지도(누구나 쓰는 공개 자료)에서 그 자리 조각 하나만 받아 건물 윤곽·층수·높이·지붕을 꺼낸다. 열쇠 없음.
// 파일은 PMTiles v3(한 파일에 든 지도 조각 묶음), 조각은 MVT(벡터 타일)다. 필요한 부분만 읽는 작은 해독기.
import { toXZ } from './kakao.js';
const HOST = 'https://tiles.overturemaps.org', LIST = 'https://stac.overturemaps.org/catalog.json', Z = 14, D = Math.PI / 180;
const get = async (url, a, n, ms = 15000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { signal: c.signal, ...(n ? { headers: { Range: `bytes=${a}-${a + n - 1}` } } : {}) }); if (!r.ok) throw new Error('건물 자료 ' + r.status); return new Uint8Array(await r.arrayBuffer()); } finally { clearTimeout(t); } };
const gunzip = async b => b[0] === 31 && b[1] === 139 ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;

/* ---- 숫자 읽기 ---- */
class Buf { constructor(b) { this.b = b; this.p = 0; } get end() { return this.p >= this.b.length; }
  int() { let r = 0, m = 1, c; do { c = this.b[this.p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; }
  bytes() { const n = this.int(), s = this.b.subarray(this.p, this.p += n); return s; }
  skip(t) { if (t === 0) this.int(); else if (t === 1) this.p += 8; else if (t === 2) this.bytes(); else this.p += 4; } }
const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength), text = b => new TextDecoder().decode(b), zig = v => v % 2 ? -(v + 1) / 2 : v / 2;

/* ---- PMTiles ---- */
/** 확대 z의 칸(x,y) → 힐베르트 순번 */
export function tileId(z, x, y) { let id = (4 ** z - 1) / 3; for (let s = 2 ** (z - 1); s >= 1; s /= 2) { const rx = Math.floor(x / s) % 2, ry = Math.floor(y / s) % 2; id += s * s * ((3 * rx) ^ ry); x %= s; y %= s; if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; } } return id; }
function entries(b) { const r = new Buf(b), n = r.int(), e = Array.from({ length: n }, () => ({})); let id = 0; for (const v of e) v.id = id += r.int(); for (const v of e) v.run = r.int(); for (const v of e) v.len = r.int(); e.forEach((v, i) => { const o = r.int(); v.off = o ? o - 1 : e[i - 1].off + e[i - 1].len; }); return e; }
const find = (e, id) => { let a = 0, b = e.length - 1, hit = null; while (a <= b) { const m = (a + b) >> 1; if (e[m].id <= id) { hit = e[m]; a = m + 1; } else b = m - 1; } return hit && (!hit.run || id < hit.id + hit.run) ? hit : null; };
let head; const open = () => head ||= (async () => {
  const last = JSON.parse(text(await get(LIST))).latest, url = `${HOST}/${last}/buildings.pmtiles`, b = await get(url, 0, 16384), v = view(b), u = i => Number(v.getBigUint64(i, true)); if (text(b.subarray(0, 7)) !== 'PMTiles') throw new Error('건물 자료 모양이 바뀜');
  return { url, last, leaf: u(40), data: u(56), max: b[101], root: entries(await gunzip(b.slice(u(8), u(8) + u(16)))) };
})().catch(e => { head = null; throw e; });
async function tile(x, y) { const H = await open(), id = tileId(Z, x, y); let e = find(H.root, id); for (let i = 0; e && !e.run && i < 4; i++) e = find(entries(await gunzip(await get(H.url, H.leaf + e.off, e.len))), id); return e ? gunzip(await get(H.url, H.data + e.off, e.len)) : null; }

/* ---- 벡터 타일 ---- */
function value(b) { const r = new Buf(b); let v = null; while (!r.end) { const k = r.int(), f = k >> 3; if (f === 1) v = text(r.bytes()); else if (f === 2) { v = view(b).getFloat32(r.p, true); r.p += 4; } else if (f === 3) { v = view(b).getFloat64(r.p, true); r.p += 8; } else if (f === 6) v = zig(r.int()); else if (f === 7) v = !!r.int(); else v = r.int(); } return v; }
/** 조각 → {층이름: [{props, rings:[[[x,y]...]], size}]} */
export function readTile(b) {
  const out = {}, T = new Buf(b); while (!T.end) { const k = T.int(); if (k >> 3 !== 3) { T.skip(k & 7); continue; } const L = new Buf(T.bytes()), feats = [], keys = [], vals = []; let name = '', size = 4096;
    while (!L.end) { const k = L.int(), f = k >> 3; if (f === 1) name = text(L.bytes()); else if (f === 2) feats.push(L.bytes()); else if (f === 3) keys.push(text(L.bytes())); else if (f === 4) vals.push(value(L.bytes())); else if (f === 5) size = L.int(); else L.skip(k & 7); }
    out[name] = feats.map(fb => { const F = new Buf(fb), props = {}; let type = 0, geo = null; while (!F.end) { const k = F.int(), f = k >> 3; if (f === 2) { const t = new Buf(F.bytes()); while (!t.end) { const a = t.int(); props[keys[a]] = vals[t.int()]; } } else if (f === 3) type = F.int(); else if (f === 4) geo = F.bytes(); else F.skip(k & 7); }
      const rings = []; if (type === 3 && geo) { const G = new Buf(geo); let x = 0, y = 0, cur; while (!G.end) { const c = G.int(), op = c & 7, n = c >> 3; if (op === 7) continue; for (let i = 0; i < n; i++) { x += zig(G.int()); y += zig(G.int()); if (op === 1) rings.push(cur = []); cur.push([x, y]); } } } return { props, rings, size }; }); } return out;
}

/* ---- 건물 고르기 ---- */
const cross = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/** 원점에서 다각형까지 거리(m). 안에 있으면 0 */
export function far(p) { let ins = false, d = 1e9; p.forEach((a, i) => { const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(a[0] + dx * t, a[1] + dz * t)); if ((a[1] > 0) !== (b[1] > 0) && 0 < (b[0] - a[0]) * -a[1] / (b[1] - a[1]) + a[0]) ins = !ins; }); return ins ? 0 : d; }
/** 층수를 모르면 바닥 넓이와 쓰임으로 어림 */
export function guess(area, P = {}) { const c = `${P.class || ''} ${P.subtype || ''}`; if (/apartments/.test(c)) return 15; if (/warehouse|industrial|farm|barn|greenhouse|garage|shed|agricultural|outbuilding/.test(c)) return 1; if (/commercial|office|hotel|hospital/.test(c)) return 4; if (/school|education|civic/.test(c)) return 3; return area < 130 ? 1 : area < 400 ? 2 : area < 900 ? 3 : 2; }
/**
 * 땅 가운데 at 둘레 r m 안의 건물 → [{id, pts:[[동,남]…] m, holes, floors, height, known, kind, roof, color, dist, area}]. 원점 = at.
 * known: 'height'(높이 자료 있음) | 'floors'(층수 자료 있음) | ''(어림)
 */
export async function around(at, r = 50) {
  const n = 2 ** Z, fx = (at.lng + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(at.lat * D)) / Math.PI) / 2 * n, pad = (r + 60) / (40075016 * Math.cos(at.lat * D) / n), xs = new Set([fx - pad, fx + pad].map(Math.floor)), ys = new Set([fy - pad, fy + pad].map(Math.floor)), out = new Map(), parts = [], pool = [];
  await Promise.all([...xs].flatMap(x => [...ys].map(async y => { const b = await tile(x, y); if (!b) return; const T = readTile(b), pos = (q, s) => { const lng = (x + q[0] / s) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + q[1] / s) / n))) / D; return toXZ(at, [lat, lng]); };
    for (const [layer, fs] of Object.entries(T)) for (const f of fs) { const P = f.props; if (P.is_underground || !f.rings.length) continue; let cur = null; for (const q of f.rings) { const s = cross(q), pts = q.map(p => pos(p, f.size)); if (pts.length > 1 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < .05) pts.pop(); if (pts.length < 3) continue; if (s < 0 && cur) { cur.holes.push(pts); continue; }
      const area = Math.abs(cross(pts)), dist = far(pts); cur = { id: String(P.id || `${x}_${y}_${out.size}`), pts, holes: [], area, dist, P }; const nf0 = +P.num_floors || Math.round((+P.height || 0) / 3); if (dist < 300) pool.push([area, nf0]); if (dist > r || area < 6) continue; if (layer === 'building_part') { parts.push(cur); continue; } const old = out.get(cur.id); if (!old || old.area < area) out.set(cur.id, cur); } } })));
  const has = new Set(parts.map(p => String(p.P.building_id || ''))), all = [...[...out.values()].filter(b => !(b.P.has_parts && has.has(b.id))), ...parts];
  // 300m 안의 비슷한 크기 건물 가운데 셋에 하나 넘게 층수를 알 때만 그 가운데 값을 쓴다. 드물면 높은 건물만 적힌 자료라 믿을 수 없다
  const like = a => { let v = pool.filter(q => q[0] > a * .6 && q[0] < a * 1.7).map(q => q[1]), all = v.length; v = v.filter(Boolean).sort((x, y) => x - y); return v.length >= 4 && v.length > all / 3 ? v[v.length >> 1] : 0; };
  return all.map(({ P, ...b }) => { const nf = +P.num_floors || 0, h = +P.height || 0, floors = nf || (h ? Math.max(1, Math.round(h / 3)) : like(b.area) || guess(b.area, P)); return { ...b, floors, height: h || 0, base: +P.min_height || 0, known: h ? 'height' : nf ? 'floors' : '', kind: P.class || P.subtype || '', roof: P.roof_shape || '', color: P.facade_color || '', roofColor: P.roof_color || '', name: P['@name'] || '' }; }).sort((a, b) => a.dist - b.dist);
}
