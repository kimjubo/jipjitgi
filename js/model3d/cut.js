// 벽 빼기: 보고 있는 층의 벽만 낮은 턱으로 남긴다. 벽 조각마다 이름(key)이 있어서 전부 내리거나 카메라 쪽만 내릴 수 있다.
import * as THREE from 'three';
import { S } from './geo.js';
import { at, rbox, runsOf, span, trimmed } from './shell.js';
const LOW = 130, DEEP = 2600;

/** 벽 조각 목록. 외벽은 한 면이 한 조각, 내벽은 벽마다 한 조각. of: derive 벽 → key */
export function wallPieces(d) {
  const of = new Map(), list = d.floors.flatMap((f, i) => {
    const ext = runsOf(f.loops, f.walls).map((r, j) => { const h = !!r.dx, o = h ? r.p[0] : r.p[1], e = o + (h ? r.dx : r.dy) * r.len; return { key: `${i}x${j}`, floor: i, dir: h ? 'h' : 'v', at: h ? r.p[1] : r.p[0], a: Math.min(o, e), b: Math.max(o, e) }; });
    const int = []; f.walls.forEach((w, j) => { const m = (w.a + w.b) / 2, e = w.ext && ext.find(q => q.dir === w.dir && Math.abs(q.at - w.at) < 1 && m > q.a && m < q.b), k = e ? e.key : `${i}w${j}`; of.set(w, k); if (!e) int.push({ key: k, floor: i, dir: w.dir, at: w.at, a: w.a, b: w.b }); });
    return [...ext, ...int];
  }); return { list, of };
}
/** 카메라가 있는 쪽 [x,z] -1·0·1. 45도씩 여덟 칸이고, 경계에서 떨리지 않게 지난 값을 조금 붙든다 */
export function sideOf(x, z, old = [0, 0]) { const L = Math.hypot(x, z) || 1; return [x / L, z / L].map((v, i) => Math.abs(v) > (old[i] === Math.sign(v) ? .33 : .43) ? Math.sign(v) : 0); }
/** 내릴 벽: 카메라에서 볼 때 바로 뒤에 방이 있어 그 방을 가리는 벽 */
export function lowered(d, pieces, floor, mode, side) {
  const mine = pieces.list.filter(p => p.floor === floor), L = Math.hypot(...side) || 1, v = side.map(c => -c / L), inside = (x, y) => d.floors[floor].rects.some(r => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  const hides = p => { const h = p.dir === 'h'; if (!side[h ? 1 : 0]) return false; let n = 0; for (const t of [.2, .5, .8]) { const s = p.a + (p.b - p.a) * t; for (let q = 200; q <= DEEP; q += 200) if (inside((h ? s : p.at) + v[0] * q, (h ? p.at : s) + v[1] * q)) { n++; break; } } return n > 1; };
  return new Set(['air', ...mine.filter(p => mode === 'down' || hides(p)).map(p => p.key)]);
}
/** 턱(curb)과, 앞벽만 내릴 때 서 있는 벽의 윗면·모서리 마감(cap) */
export function buildCut(P, d, W, floor) {
  const f = d.floors[floor], M = k => S([1, k]), top = P.g('curb', floor, M('cuttop')), win = P.g('curb', floor, M('cutwin')), body = P.g('curb', floor, M('cutside')), sd = P.solid('skin', 'curb', floor, 1), cap = P.g('cap', floor, M('cuttop')), post = P.g('cap', floor, M('cutside'));
  const z = f.z0 + LOW, lid = (g, r, s0, s1, a, b, z) => g.face([[s0, a, z], [s1, a, z], [s1, b, z], [s0, b, z]].map(p => at(r, ...p)), [0, 1, 0]);
  const curb = (r, s0, s1, a, b, zb, ops) => {
    const cuts = [...new Set([s0, s1, ...ops.flatMap(o => [o.a, o.b])])].filter(s => s >= s0 && s <= s1).sort((p, q) => p - q);
    for (let i = 0; i < cuts.length - 1; i++) { const u = cuts[i], v = cuts[i + 1], m = (u + v) / 2, o = ops.find(o => m > o.a && m < o.b); if (v - u < 1 || o && !o.win) continue;
      rbox(body, r, u, v, a, b, zb, z, '+y'); rbox(sd, r, u, v, a, b, zb, z); if (!o) lid(top, r, u, v, a, b, z); else { const c = (a + b) / 2; lid(win, r, u, v, a, b, z); for (const [p, q] of [[a, a + 22], [c - 14, c + 14], [b - 22, b]]) lid(top, r, u, v, p, q, z + 2); } }
  };
  const kind = (o, a, b) => ({ a, b, win: o.kind === 'window' });
  runsOf(f.loops, f.walls).forEach((r, j) => { P.key = `${floor}x${j}`; const t = W.t / 2, [s0, s1] = span(r, t, -t), A = span(r, t, W.split), B = span(r, W.split, -t);
    curb(r, s0, s1, -t, t, floor ? f.z0 : f.z0 - 130, r.holes.map(h => kind(h.o, h.s0, h.s1))); lid(cap, r, s0, s1, -t, t, f.z1 + 3);
    for (const [u, v] of [[Math.min(A[0], B[0]), Math.max(A[0], B[0], t)], [Math.min(A[1], B[1], r.len - t), Math.max(A[1], B[1])]]) if (v - u > 6) rbox(post, r, u + 2, v - 2, 2 - t, t - 2, f.z0, f.z1); });
  // 내벽끼리 만나는 자리는 서로 반 두께씩 더 나가 빈 모서리를 메운다(윗면 색이 같아 겹쳐도 티가 안 난다)
  for (const w of f.walls) if (!w.ext) { P.key = P.walls.of.get(w); const t = w.thick / 2, [p, q] = trimmed(f, w), a = p > w.a + t + 1 ? p : w.a - t, b = q < w.b - t - 1 ? q : w.b + t, r = w.dir === 'h' ? { p: [0, w.at], dx: 1, dy: 0, nx: 0, ny: -1 } : { p: [w.at, 0], dx: 0, dy: 1, nx: 1, ny: 0 };
    curb(r, a, b, -t, t, f.z0 - (floor ? 6 : 130), w.openings.map(o => { const c = w.dir === 'h' ? o.x : o.y; return kind(o, c - o.w / 2, c + o.w / 2); })); lid(cap, r, a, b, -t, t, f.z1 + 3); }
  P.key = null;
}
/** 이름 붙은 구간 가운데 보일 것만 색인으로 추린다. keep 이 없으면 전부. 남은 삼각형이 있으면 true */
export function trim(e, id, keep) {
  const g = e.geometry; if (!keep) { if (g.index) g.setIndex(null); return true; } const memo = e.memo ||= new Map(); let ix = memo.get(id);
  if (!ix) { const n = g.attributes.position.count, out = []; e.cuts.forEach(([s, k], i) => { if (keep(k)) for (let v = s, t = e.cuts[i + 1]?.[0] ?? n; v < t; v++) out.push(v); }); memo.set(id, ix = new THREE.BufferAttribute(n > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1)); }
  if (g.index !== ix) g.setIndex(ix); return ix.count > 0;
}
