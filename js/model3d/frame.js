// 뼈대: 경량목구조·스틸 스터드 @406, 헤더·깔도리·장선·서까래 / 콘크리트조 철근 @200. 물량 모듈과 같은 간격.
// 구조계산 결과가 아니라 보통 쓰는 규격의 배치 그림이다.
import { unionRects } from '../core/model.js';
import { S, hatchLines, grow } from './geo.js';
import { at, rbox, runsOf, span, profile, trimmed } from './shell.js';
import { facets, ridges } from './roof.js';
const K = 1 / 1000, OC = 406, T = 38;

export function buildFrame(P, project, d, W, holes) {
  const topI = d.floors.length - 1, main = d.mainRoof, mat = W.steel ? 'steel' : 'stud';
  if (!W.light) rebar(P, d, W);
  if (W.light) d.floors.forEach((f, i) => {
    const g = P.g('frame', i, S([1, mat], [9, null])), zb = i ? f.z0 : f.z0 - 130, zt = i < topI || main?.type === '평지붕' ? f.z1 - W.slab : f.z1;
    for (const [j, r] of runsOf(f.loops, f.walls).entries()) { P.key = `${i}x${j}`; const [s0, s1] = span(r, W.mid + W.st / 2, W.mid - W.st / 2); studs(g, r, s0, s1, W.mid, W.st, zb, zt, r.holes.map(h => ({ a: h.s0, b: h.s1, z0: f.z0 + (h.o.sill || 0), z1: f.z0 + (h.o.sill || 0) + h.o.h, win: h.o.kind === 'window' })));
      if (i === topI && main && main.type !== '평지붕') { const G = P.g('gable', i, S([2, mat], [9, null])), pf = profile(r, main, W.mid, f.z1, [s0, s1]), hAt = s => { for (let j = 0; j < pf.length - 1; j++) if (s >= pf[j][0] && s <= pf[j + 1][0]) { const t = (s - pf[j][0]) / (pf[j + 1][0] - pf[j][0] || 1); return pf[j][1] + t * (pf[j + 1][1] - pf[j][1]); } return 0; };
        for (let s = s0 + T / 2; s < s1; s += OC) { const h = hAt(s); if (h > 60) rbox(G, r, s - T / 2, s + T / 2, W.mid - W.st / 2, W.mid + W.st / 2, f.z1, f.z1 + h - T); } for (let j = 0; j < pf.length - 1; j++) if (pf[j][1] + pf[j + 1][1] > 60) G.beam(at(r, pf[j][0], W.mid, f.z1 + pf[j][1] - T), at(r, pf[j + 1][0], W.mid, f.z1 + pf[j + 1][1] - T), W.st * K, T * K); } }
    for (const w of f.walls) if (!w.ext) { P.key = P.walls.of.get(w); const [a, b] = trimmed(f, w), r = w.dir === 'h' ? { p: [0, w.at], dx: 1, dy: 0, nx: 0, ny: -1 } : { p: [w.at, 0], dx: 0, dy: 1, nx: 1, ny: 0 }; studs(g, r, a, b, 0, W.si, zb, zt, w.openings.map(o => { const c = w.dir === 'h' ? o.x : o.y; return { a: c - o.w / 2, b: c + o.w / 2, z0: f.z0 + (o.sill || 0), z1: f.z0 + (o.sill || 0) + o.h, win: o.kind === 'window' }; })); }
    P.key = null; if (i < topI || main?.type === '평지붕') { const J = P.g(i < topI ? 'floor' : 'roof', i < topI ? i + 1 : i, S([i < topI ? 1 : 2, mat], [9, null])), up = d.floors[i + 1], rs = up ? up.rects : f.rects, hs = holes[i + 1] || []; joists(J, rs, hs, f.z1 - W.slab, W, f.z1 - (up ? 34 : 2), f.walls); const lowRest = up ? unionRects(f.rects, up.rects) : []; if (lowRest.length) joists(P.g('terrace', i + 1, S([1, mat], [9, null])), lowRest, [], f.z1 - W.slab, W, f.z1 - 2, f.walls); }
  });
  if (main && main.type !== '평지붕' && !W.rc) { const L = topI, g = P.g('roof', L, S([2, mat], [9, null])), h = 230, fs = facets(main), q = Math.hypot(1, main.pitch), z = p => (main.zAt(...p)) * K, P3 = (p, dz = 0) => [p[0] * K, z(p) + dz * K, p[1] * K];
    for (const { poly, g: v } of fs) for (const [a, b] of hatchLines(poly, v[0], v[1], OC, 19)) g.beam(P3(a, 2), P3(b, 2), T * K, h * q * K);
    for (const e of ridges(fs)) g.beam(P3(e.a, -30), P3(e.b, -30), .06, .3);
    if (main.type !== '외쪽') { const f = d.floors[L]; joists(P.g('roof', L, S([2, mat], [9, null])), f.rects, [], f.z0 + f.ceiling + 14, W, f.z0 + f.ceiling + 154, f.walls); } } // 천장 장선 2x6
}
/** 스터드 벽 한 줄: 밑깔도리 1 · 위깔도리 2 · 개구부는 헤더+받침 스터드 */
function studs(g, r, s0, s1, mid, dep, z0, z1, ops) {
  const d0 = mid - dep / 2, d1 = mid + dep / 2, box = (a, b, y0, y1) => b - a > 1 && y1 - y0 > 1 && rbox(g, r, a, b, d0, d1, y0, y1), os = ops.filter(o => o.b > s0 && o.a < s1).sort((a, b) => a.a - b.a), top = z1 - 2 * T;
  box(s0, s1, top, top + T - 2); box(s0, s1, top + T, z1); let c = s0; for (const o of os) if (o.z0 < z0 + 160) { box(c, o.a, z0, z0 + T); c = o.b; } box(c, s1, z0, z0 + T);
  const post = s => box(s - T / 2, s + T / 2, z0 + T, top), xs = []; for (let s = s0 + T / 2; s < s1 - T; s += OC) xs.push(s); xs.push(s1 - T / 2);
  for (const s of xs) { const o = os.find(o => s > o.a - T * 2 && s < o.b + T * 2); if (!o) { post(s); continue; } if (s > o.a + 20 && s < o.b - 20) { const hz = o.z1 + 235; if (hz < top - 40) box(s - T / 2, s + T / 2, hz, top); if (o.win && o.z0 > z0 + 160) box(s - T / 2, s + T / 2, z0 + T, o.z0 - T); } }
  for (const o of os) { for (const [s, k] of [[o.a, -1], [o.b, 1]]) { box(Math.min(s, s + k * T), Math.max(s, s + k * T), z0 + T, o.z1); post(s + k * T * 1.55); } rbox(g, r, o.a - T, o.b + T, d0 + 4, d1 - 4, o.z1, Math.min(top, o.z1 + 235)); if (o.win && o.z0 > z0 + 160) box(o.a, o.b, o.z0 - T, o.z0); }
}
/** 짧은 쪽으로 걸친 장선 + 테두리 */
function joists(g, rects, holes, z0, W, z1) {
  for (const q of unionRects(grow(rects, W.split - 2), holes)) { const along = q.w <= q.h, n = along ? q.h : q.w, bx = (u0, u1, v0, v1) => along ? g.box((q.x + v0) * K, z0 * K, (q.y + u0) * K, (q.x + v1) * K, z1 * K, (q.y + u1) * K) : g.box((q.x + u0) * K, z0 * K, (q.y + v0) * K, (q.x + u1) * K, z1 * K, (q.y + v1) * K), m = along ? q.w : q.h;
    for (let u = 0; u < n - T; u += OC) bx(u, u + T, T, m - T); bx(n - T, n, T, m - T); bx(0, n, 0, T); bx(0, n, m - T, m); }
}
function rebar(P, d, W) {
  if (!W.rc) return; const M = S([1, 'rebar'], [3, null]), G = 200, r8 = .008, bar = (g, a, b) => g.box(Math.min(a[0], b[0]) - r8, Math.min(a[1], b[1]) - r8, Math.min(a[2], b[2]) - r8, Math.max(a[0], b[0]) + r8, Math.max(a[1], b[1]) + r8, Math.max(a[2], b[2]) + r8);
  const wall = (g, r, s0, s1, ds, z0, z1, ops) => { const hit = (s, z) => ops.some(o => s > o.a - 40 && s < o.b + 40 && z > o.z0 - 40 && z < o.z1 + 40); for (const dd of ds) { for (let s = s0 + 40; s < s1; s += G) { const o = ops.find(o => s > o.a - 40 && s < o.b + 40), seg = o ? [[z0, o.z0 - 40], [o.z1 + 40, z1]] : [[z0, z1 + 300]]; for (const [a, b] of seg) if (b - a > 60) bar(g, at(r, s, dd, a), at(r, s, dd, b)); }
      for (let z = z0 + 100; z < z1; z += G) { let c = s0; for (const o of [...ops].sort((a, b) => a.a - b.a)) if (hit((o.a + o.b) / 2, z)) { if (o.a - 40 > c) bar(g, at(r, c, dd, z), at(r, o.a - 40, dd, z)); c = o.b + 40; } if (s1 > c) bar(g, at(r, c, dd, z), at(r, s1, dd, z)); } } };
  d.floors.forEach((f, i) => { const g = P.g('frame', i, M), zb = i ? f.z0 - W.slab : f.z0 - 130; for (const [j, r] of runsOf(f.loops, f.walls).entries()) { P.key = `${i}x${j}`; const e = W.st / 2 - 45; wall(g, r, 0, r.len, [W.mid - e, W.mid + e], zb, f.z1, r.holes.map(h => ({ a: h.s0, b: h.s1, z0: f.z0 + (h.o.sill || 0), z1: f.z0 + (h.o.sill || 0) + h.o.h }))); }
    for (const w of f.walls) if (!w.ext) { P.key = P.walls.of.get(w); const r = w.dir === 'h' ? { p: [0, w.at], dx: 1, dy: 0, nx: 0, ny: -1 } : { p: [w.at, 0], dx: 0, dy: 1, nx: 1, ny: 0 }; wall(g, r, w.a, w.b, [0], zb, f.z1, w.openings.map(o => { const c = w.dir === 'h' ? o.x : o.y; return { a: c - o.w / 2, b: c + o.w / 2, z0: f.z0 + (o.sill || 0), z1: f.z0 + (o.sill || 0) + o.h }; })); } P.key = null; });
}
