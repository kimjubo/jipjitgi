// 지붕: 경사면 조각을 반평면 자르기로 구해 박공·외쪽·모임을 한 방식으로 만든다. 평지붕은 파라펫까지.
import { unionRects, outlineLoops } from '../core/model.js';
import { S, ST, clip, hatchLines, grow } from './geo.js';
import { band, rbox, runsOf, span, profile } from './shell.js';
import { railing } from './openings.js';
import { roofRib } from './materials.js';
import { roofGeom } from '../drawings/axon.js';
const K = 1 / 1000;

/** 경사면 조각 [{poly:[[x,y]...], g:[gx,gy] 오르막 방향}] (mm) */
export function facets(roof) {
  if (roof.wings?.length > 1) { const G = roofGeom(roof), out = [...G.facets]; out.lines = G.lines; return out; } // ㄱ·ㄷ자: 날개마다 용마루, 만나는 곳은 골짜기
  const b = roof.bbox, cx = b.x + b.w / 2, cy = b.y + b.h / 2, out = [], R = q => [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]], add = (p, g) => p && out.push({ poly: p, g });
  for (const q of roof.cover) { const p = R(q);
    if (roof.type === '박공') { if (roof.zAt(cx, cy) > roof.zAt(b.x, cy)) { add(clip(p, 1, 0, cx), [1, 0]); add(clip(p, -1, 0, -cx), [-1, 0]); } else { add(clip(p, 0, 1, cy), [0, 1]); add(clip(p, 0, -1, -cy), [0, -1]); } }
    else if (roof.type === '외쪽') add(p, [Math.sign(roof.zAt(1, 0) - roof.zAt(0, 0)), Math.sign(roof.zAt(0, 1) - roof.zAt(0, 0))]);
    else { const F = [[1, 0, -b.x], [-1, 0, b.x + b.w], [0, 1, -b.y], [0, -1, b.y + b.h]]; F.forEach((a, i) => { let s = p; F.forEach((c, j) => { if (i !== j && s) s = clip(s, a[0] - c[0], a[1] - c[1], c[2] - a[2]); }); add(s, [a[0], a[1]]); }); } }
  return out;
}
/** 용마루·귀마루: 두 경사면이 만나는 볼록 모서리 */
export function ridges(fs) {
  if (fs.lines) return fs.lines.filter(l => l.kind !== 'valley');
  const seen = new Map(); for (const f of fs) f.poly.forEach((p, i) => { const q = f.poly[(i + 1) % f.poly.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 20) return; const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], k = m.map(v => Math.round(v / 5)).join(); if (seen.has(k)) { const o = seen.get(k); if (o.g.join() !== f.g.join()) o.hit = true; } else seen.set(k, { a: p, b: q, g: f.g, hit: false }); });
  return [...seen.values()].filter(e => e.hit);
}
const P3 = (roof, p, dz = 0) => [p[0] * K, (roof.zAt(p[0], p[1]) + dz) * K, p[1] * K];

export function buildRoofs(P, project, d, W) {
  const fin = project.house.finishes.roof || '', top = d.floors.length - 1;
  d.roofs.forEach(roof => { if (roof.type === '평지붕') flat(P, d, roof, W, roof.level < top); else pitched(P, d, roof, W, fin); });
}
function pitched(P, d, roof, W, fin) {
  const L = roof.level, fs = facets(roof), q = Math.hypot(1, roof.pitch), T = (W.light || W.brick ? 246 : 200) * q, rib = roofRib(fin);
  const cover = P.g('roof', L, W.rc ? S([2, 'form'], [3, 'conc'], [4, 'under'], [8, 'roof']) : S([3, 'osb'], [4, 'under'], [8, 'roof'])), sof = P.g('roof', L, W.rc ? S([2, 'form'], [3, 'conc'], [7, 'soffit']) : S([7, 'soffit'])), under = W.rc ? null : P.g('roof', L, S([3, 'osb'], [7, null])), fas = P.g('roof', L, W.rc ? S([2, 'form'], [3, 'conc'], [7, 'trim']) : S([2, 'stud'], [7, 'trim'])), ins = P.solid(W.rc ? 'conc' : 'batt', 'roof', L, W.rc ? 3 : 9), skin = P.solid('osb', 'roof', L, 3), top = P.solid('skin', 'roof', L, 8);
  for (const { poly, g } of fs) {
    const n = [-g[0] * roof.pitch / q, 1 / q, -g[1] * roof.pitch / q], uv = p => [(p[0] * Math.abs(g[1]) + p[1] * Math.abs(g[0])) * K, (p[0] * g[0] + p[1] * g[1]) * K * q];
    cover.face(poly.map(p => P3(roof, p, T)), n, poly.map(uv)); sof.face(poly.map(p => P3(roof, p)), n.map(v => -v)); under?.face(poly.map(p => P3(roof, p, T - 12)), n.map(v => -v));
    const m = poly.map(p => [p[0] * K, p[1] * K]), zz = k => (x, y) => (roof.zAt(x / K, y / K) + k) * K; ins.prism(m, zz(0), zz(T - 16)); skin.prism(m, zz(T - 16), zz(T - 2)); top.prism(m, zz(T - 2), zz(T + 24));
    if (rib) for (const [a, b] of hatchLines(poly, g[0], g[1], rib === 'round' ? 300 : 430)) { const G = P.g('roof', L, S([ST.roofing, rib === 'round' ? 'roof' : 'trim'])), A = P3(roof, a, T), B = P3(roof, b, T); if (rib === 'round') { A[1] += .005; B[1] += .005; G.rod(A, B, .055, 8); } else G.beam(A, B, .022, .034); }
  }
  // 처마·박공 옆면(띠장)과 물받이·선홈통
  const kinks = fs.flatMap(f => f.poly), multi = roof.wings?.length > 1; let gutters = [];
  for (const lp of roof.loops) lp.forEach((p, i) => { const e = lp[(i + 1) % lp.length], len = Math.hypot(e[0] - p[0], e[1] - p[1]), dx = (e[0] - p[0]) / len, dy = (e[1] - p[1]) / len, n = [dy, 0, -dx], ss = [...new Set([0, len, ...kinks.filter(k => Math.abs((k[0] - p[0]) * dy - (k[1] - p[1]) * dx) < 1).map(k => Math.round((k[0] - p[0]) * dx + (k[1] - p[1]) * dy)).filter(s => s > 1 && s < len - 1)])].sort((a, b) => a - b), X = s => [p[0] + dx * s, p[1] + dy * s];
    for (let j = 0; j < ss.length - 1; j++) { const a = X(ss[j]), b = X(ss[j + 1]); const e0 = j ? 0 : 24, e1 = j === ss.length - 2 ? 24 : 0, O = (q, k, dz) => { const v = P3(roof, q, dz); v[0] += (n[0] * 24 + dx * k) * K; v[2] += (n[2] * 24 + dy * k) * K; return v; }, lo = [O(a, -e0, 0), O(b, e1, 0)], hi = [O(a, -e0, T + 6), O(b, e1, T + 6)]; fas.face([lo[0], lo[1], hi[1], hi[0]], n); fas.face([P3(roof, a), P3(roof, b), lo[1], lo[0]], [0, -1, 0]); fas.face([P3(roof, a, T + 6), P3(roof, b, T + 6), hi[1], hi[0]], [0, 1, 0]); } // 띠장은 서까래 끝보다 24mm 앞
    const from = gutters.length; for (const [u, v] of multi ? ss.slice(1).map((s, j) => [ss[j], s]) : [[0, len]]) { const mid = X((u + v) / 2), o = roof.zAt(mid[0] + n[0] * 100, mid[1] + n[2] * 100) - roof.zAt(...mid), c = X(u), h = roof.zAt(...X(v)) - roof.zAt(...c), g = gutters[from] && gutters.at(-1); if (!(o < -5 && Math.abs(h) < 1)) continue; if (g && Math.hypot(g.b[0] - c[0], g.b[1] - c[1]) < 1) { g.b = X(v); g.len += v - u; } else gutters.push({ a: c, b: X(v), n: [n[0], n[2]], z: roof.zAt(...mid) + T, len: v - u }); } });
  if (multi) { for (const v of fs.lines.filter(l => l.kind === 'valley')) P.g('roof', L, S([ST.roofing, 'trim'])).beam(P3(roof, v.a, T + 4), P3(roof, v.b, T + 4), .3, .012); wingGables(P, d, roof, W, fs); } // 골짜기 물받이 강판
  for (const r of ridges(fs)) { const cap = P.g('roof', L, S([ST.roofing, 'trim'])), a = P3(roof, r.a, T - 6), b = P3(roof, r.b, T - 6); cap.beam(a, b, rib === 'round' ? .26 : .2, rib === 'round' ? .13 : .055); }
  for (const g of gutters) { const m = P.g('roof', L, S([ST.roofing, 'trim'])), t = [(g.b[0] - g.a[0]) / g.len, (g.b[1] - g.a[1]) / g.len], V = (s, o, z) => [(g.a[0] + t[0] * s + g.n[0] * o) * K, z * K, (g.a[1] + t[1] * s + g.n[1] * o) * K], bx = (o0, o1, z0, z1) => { const a = V(0, o0, z0), b = V(g.len, o1, z1); m.box(...a, ...b); }; bx(0, 10, g.z - 130, g.z - 12); bx(10, 115, g.z - 130, g.z - 122); bx(107, 117, g.z - 130, g.z - 20); for (const s of [0, g.len - 8]) { const a = V(s, 0, g.z - 130), b = V(s + 8, 117, g.z - 20); m.box(...a, ...b); }
    const ov = roof.overhang, wall = -(ov - W.t / 2) + 55, lv = d.floors[L], zl = d.floors.slice(0, L).some(f => !covers(f, g, t, wall)) ? d.floors[L].z0 + 250 : 60; if (g.len < 2500) continue; const clear = c => Math.min(9e9, ...lv.walls.filter(w => w.ext).flatMap(w => w.openings.map(o => { const q = V(c, wall, 0); return Math.hypot(q[0] / K - o.x, q[2] / K - o.y); }))), ends = [ov - W.t / 2 + 140, g.len - ov + W.t / 2 - 140]; if (g.len < 5000) ends.sort((x, y) => clear(y) - clear(x)).length = 1; for (const s0 of ends) { let s = null; const dir = s0 < g.len / 2 ? 1 : -1; for (let k = 0; k <= 2400 && s === null; k += 100) for (const c of [s0 + dir * k, s0 - dir * k]) if (c > 100 && c < g.len - 100 && nearWall(lv, V(c, wall, 0)) && !d.floors.slice(0, L + 1).some(f => f.z1 > zl && onHole(f, V(c, wall, 0)))) { s = c; break; } if (s === null) continue; // 창·문 앞은 비켜 내린다
      const a = V(s, 60, g.z - 125), b = V(s, 60, g.z - 200), c = V(s, wall, g.z - 420), e = V(s, wall, zl); m.rod(a, b, .038); m.rod(b, c, .038); m.rod(c, e, .038); m.ball(...b, .04); m.ball(...c, .04); } }
}
/** 벽 윗선(shell.js profile)이 날개 용마루를 놓친 자리만 삼각벽을 채운다. profile 이 꺾임을 다 알면 아무것도 안 그린다 */
function wingGables(P, d, roof, W, fs) {
  const f = d.floors[roof.level], M = W.light ? S([3, 'osb'], [4, 'wrap'], [6, 'eps'], [7, 'ext']) : S([6, 'eps'], [7, 'ext']), C = W.light ? S([9, 'gyp']) : W.rc ? S([2, 'form'], [3, 'conc'], [9, 'gyp']) : S([1, 'block'], [9, 'gyp']);
  for (const r of runsOf(f.loops)) for (const [b, a, g] of [[W.t / 2, W.split, P.g('gable', f.index, M)], [W.split, -W.t / 2, P.g('gable', f.index, C)]]) {
    const [s0, s1] = span(r, b, a), pf = profile(r, roof, b, f.z1, [s0, s1]), low = s => { const j = Math.max(1, pf.findIndex((p, i) => i && p[0] >= s - 1e-6)), [u, h] = pf[j - 1], [v, k] = pf[j]; return h + (k - h) * (s - u) / (v - u || 1); }, hi = s => Math.max(0, roof.zAt(r.p[0] + r.dx * s + r.nx * b, r.p[1] + r.dy * s + r.ny * b) - f.z1);
    const ss = [...new Set([...pf.map(p => p[0]), ...fs.flatMap(q => q.poly.flatMap((p, i) => { const e = q.poly[(i + 1) % q.poly.length], o = t => (t[0] - r.p[0]) * r.nx + (t[1] - r.p[1]) * r.ny - b, s = t => (t[0] - r.p[0]) * r.dx + (t[1] - r.p[1]) * r.dy, m = o(p), n = o(e); return Math.abs(m) < 1 ? [s(p)] : m * n < 0 ? [s(p) + (s(e) - s(p)) * m / (m - n)] : []; })), ...wallKinks(roof, r)].filter(s => s >= s0 && s <= s1).map(s => Math.round(s * 10) / 10))].sort((x, y) => x - y);
    const z = (s, d, h) => { const v = [(r.p[0] + r.dx * s + r.nx * d) * K, (f.z1 + h) * K, (r.p[1] + r.dy * s + r.ny * d) * K]; return v; }, n = [r.nx, 0, r.ny];
    for (let i = 1; i < ss.length; i++) { const u = ss[i - 1], v = ss[i], [lu, lv, hu, hv] = [low(u), low(v), hi(u), hi(v)]; if (hu - lu < 5 && hv - lv < 5) continue; const q = d => [z(u, d, lu), z(v, d, lv), z(v, d, Math.max(lv, hv)), z(u, d, Math.max(lu, hu))]; g.face(q(b), n); g.face(q(a), n.map(c => -c)); } }
}
/** 벽 아래에서 지붕 높이가 z0(벽 윗선)를 지나는 자리 */
const wallKinks = (roof, r) => roof.wings.flatMap(w => { const q = w.rect; return r.dx ? [q.x, q.x + q.w].map(x => (x - r.p[0]) * r.dx) : [q.y, q.y + q.h].map(y => (y - r.p[1]) * r.dy); });
const covers = (f, g, t, wall) => { const s = g.len / 2, x = g.a[0] + t[0] * s + g.n[0] * (wall - 400), y = g.a[1] + t[1] * s + g.n[1] * (wall - 400); return f.rects.some(r => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) && !f.rects.some(r => { const a = g.a[0] + t[0] * s + g.n[0] * (wall + 60), b = g.a[1] + t[1] * s + g.n[1] * (wall + 60); return a > r.x && a < r.x + r.w && b > r.y && b < r.y + r.h; }); };
const onHole = (f, p) => f.walls.some(w => w.ext && w.openings.some(o => w.dir === 'h' ? Math.abs(p[2] / K - w.at) < 260 && Math.abs(p[0] / K - o.x) < o.w / 2 + 110 : Math.abs(p[0] / K - w.at) < 260 && Math.abs(p[2] / K - o.y) < o.w / 2 + 110));
const nearWall = (f, p) => f.walls.some(w => w.ext && (w.dir === 'h' ? Math.abs(p[2] / K - w.at) < 260 && p[0] / K > w.a - 200 && p[0] / K < w.b + 200 : Math.abs(p[0] / K - w.at) < 260 && p[2] / K > w.a - 200 && p[2] / K < w.b + 200));

function flat(P, d, roof, W, terrace) {
  const part = terrace ? 'terrace' : 'roof', L = terrace ? roof.level + 1 : roof.level, z = roof.z0, up = d.floors[roof.level + 1], H = roof.parapet || 600, B = (g, q, a, b, skip) => g.box(q.x * K, a * K, q.y * K, (q.x + q.w) * K, b * K, (q.y + q.h) * K, skip);
  const deck = P.g(part, L, W.light ? S([3, 'osb'], [4, 'under'], [8, 'membrane']) : S([2, 'form'], [3, 'conc'], [8, 'membrane'])), body = unionRects(grow(roof.rects, W.split), up && terrace ? grow(up.rects, -W.t / 2) : []);
  for (const q of body) { B(deck, q, z + (W.light ? 0 : -W.slab), z + 180); B(P.solid(W.light ? 'joist' : 'conc', part, L, 3), q, z - W.slab, z); B(P.solid('eps', part, L, 6), q, z, z + 180); }
  const M = W.light ? { a: S([2, 'stud'], [3, 'osb'], [4, 'wrap'], [6, 'eps'], [7, 'ext']), b: S([3, 'osb'], [4, 'under'], [8, 'membrane']) } : { a: S([2, W.brick ? 'block' : 'form'], [3, W.brick ? 'block' : 'conc'], [6, 'eps'], [7, 'ext']), b: S([3, 'conc'], [4, 'under'], [8, 'membrane']) };
  for (const r of runsOf(outlineLoops(roof.rects))) for (const [s0, s1, t0, t1] of open(r, terrace ? up?.rects || [] : [])) { const sp = (b, a) => { const e = span(r, b, a); return [t0 ? e[0] : s0, t1 ? e[1] : s1]; }, o = P.g(part, L, M.a), n = P.g(part, L, M.b);
    band(r, W.t / 2, W.split, z, z + H, [], o, o, o, sp(W.t / 2, W.split)); band(r, W.split, -W.t / 2, z, z + H, [], n, n, n, sp(W.split, -W.t / 2)); const c = sp(W.t / 2, -W.t / 2); rbox(P.solid('skin', part, L, 7), r, c[0], c[1], W.split, W.t / 2, z, z + H); rbox(P.solid(W.light ? 'batt' : 'conc', part, L, 3), r, c[0], c[1], -W.t / 2, W.split, z, z + H);
    const e = sp(W.t / 2 + 30, -W.t / 2 - 20); rbox(P.g(part, L, S([ST.roofing, 'trim'])), r, e[0], e[1], -W.t / 2 - 20, W.t / 2 + 30, z + H, z + H + 32);
    if (terrace) railing(P.g(part, L, S([9, 'dark'])), r, s0 + (t0 ? 0 : 60), s1, 0, z + H + 30, Math.max(300, 1200 + 180 - H)); } // 옥상 난간 1.2m 이상(건축법 시행령 제40조)

}
/** 외곽 줄에서 윗층 벽에 붙은 구간을 뺀 나머지 [s0,s1,시작이 모서리인가,끝이 모서리인가] */
function open(r, rects) {
  let list = [[0, r.len]]; for (const q of rects) { const x = r.p[0] + r.nx * 50, y = r.p[1] + r.ny * 50, h = !!r.dx, inn = h ? y > q.y && y < q.y + q.h : x > q.x && x < q.x + q.w; if (!inn) continue; const c = h ? [q.x - r.p[0], q.x + q.w - r.p[0]] : [q.y - r.p[1], q.y + q.h - r.p[1]], [a, b] = c.map(v => v * (h ? r.dx : r.dy)).sort((m, n) => m - n); list = list.flatMap(([m, n]) => [[m, Math.min(n, a)], [Math.max(m, b), n]].filter(k => k[1] - k[0] > 10)); }
  return list.map(([a, b]) => [a, b, a < 1, b > r.len - 1]);
}
