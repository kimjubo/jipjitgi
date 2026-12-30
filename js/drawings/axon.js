// 표지용 부등각 투상도(남동쪽 위에서 본 집). 뒤에서 앞으로 덮어 그리는 방식이라 순수 SVG로 충분하다.
import { LW, poly } from './frame.js';
import { bboxOf, polyArea } from '../core/model.js';
import { insetLoop } from './geom.js';

const CX = Math.cos(Math.PI / 6), SY = Math.sin(Math.PI / 6);
/** 방 경계마다 끊긴 외벽을 한 면으로 잇는다(투상도에 가짜 이음선이 생기지 않게) */
function faces(f) {
  const out = []; for (const w of f.walls.filter(w => w.face === 'S' || w.face === 'E').sort((a, b) => a.a - b.a)) {
    const q = out.find(o => o.face === w.face && o.at === w.at && o.b === w.a); if (q) { q.b = w.b; q.openings.push(...w.openings); } else out.push({ face: w.face, dir: w.dir, at: w.at, a: w.a, b: w.b, openings: [...w.openings] }); }
  return out.map(w => w.dir === 'h' ? { ...w, x1: w.a, x2: w.b, y1: w.at, y2: w.at } : { ...w, x1: w.at, x2: w.at, y1: w.a, y2: w.b }).sort((a, b) => a.x1 + a.x2 + a.y1 + a.y2 - b.x1 - b.x2 - b.y1 - b.y2);
}
const iso = (x, y, z) => [(x - y) * CX, (x + y) * SY - z];
/** 볼록 다각형을 직사각형으로 자른다 */
function clip(pts, r) {
  const cut = (P, f) => P.flatMap((a, i) => { const b = P[(i + 1) % P.length], fa = f(a), fb = f(b), t = fa / (fa - fb), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return fa >= 0 ? (fb >= 0 ? [b] : [m]) : (fb >= 0 ? [m, b] : []); });
  let q = pts; for (const f of [p => p[0] - r.x, p => r.x + r.w - p[0], p => p[1] - r.y, p => r.y + r.h - p[1]]) { if (!q.length) return []; q = cut(q, f); } return q;
}
/** 볼록 다각형에서 a·x+b·y ≤ c 인 쪽만 남긴다. 남는 게 없으면 null */
export const cutPoly = (P, a, b, c) => { const f = p => a * p[0] + b * p[1] - c, out = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], u = f(p), v = f(q); if (u <= 1e-6) out.push(p); if ((u < -1e-6 && v > 1e-6) || (u > 1e-6 && v < -1e-6)) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); return out.length > 2 && polyArea(out) > 10 ? out : null; };
const geomCache = new WeakMap();
/** 날개가 여럿인 박공·모임 지붕을 볼록한 경사면 조각과 모서리 선으로 푼다(3D·입면·지붕 평면이 같이 쓴다).
 *  → { facets:[{poly, g:오르막 방향, edges:[[a,b]] 실제로 꺾이거나 끝나는 변}], lines:[{kind:'ridge'|'hip'|'valley', a, b}] } 집 좌표 mm */
export function roofGeom(r) {
  if (geomCache.has(r)) return geomCache.get(r);
  const W = r.wings.map(w => { const q = w.rect, X = w.ridge === 'x', all = [[1, 0, -q.x], [-1, 0, q.x + q.w], [0, 1, -q.y], [0, -1, q.y + q.h]]; // 면마다 높이 = g·p + c (물매 곱하기 전)
    return { planes: r.type === '모임' ? all : X ? all.slice(2) : all.slice(0, 2), ends: r.type === '모임' ? [] : X ? [[1, 0, w.span[1]], [-1, 0, -w.span[0]]] : [[0, 1, w.span[1]], [0, -1, -w.span[0]]] }; }), facets = [];
  W.forEach((w, i) => w.planes.forEach((a, n) => r.cover.forEach(k => {
    let P = [[k.x, k.y], [k.x + k.w, k.y], [k.x + k.w, k.y + k.h], [k.x, k.y + k.h]];
    for (const e of w.ends) P = P && cutPoly(P, ...e); w.planes.forEach((q, m) => { if (m !== n && P) P = cutPoly(P, a[0] - q[0], a[1] - q[1], q[2] - a[2]); });
    let list = P ? [P] : []; W.forEach((v, j) => { if (j === i) return; // 다른 날개가 더 높은 곳은 뺀다
      const H = [...v.ends, ...v.planes.map(q => [a[0] - q[0], a[1] - q[1], q[2] - a[2]])];
      list = list.flatMap(p => { const keep = []; let c = p; for (const [x, y, z] of H) { if (!c) break; if (!x && !y) { if (z > 1e-6 || (Math.abs(z) <= 1e-6 && j < i)) continue; keep.push(c); c = null; break; } const o = cutPoly(c, -x, -y, -z); if (o) keep.push(o); c = cutPoly(c, x, y, z); } return keep; }); });
    list.forEach(poly => facets.push({ poly, g: [a[0], a[1]] })); })));
  // 같은 면의 조각은 합쳐도 볼록하면 합친다(이음매 줄이기)
  const same = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5, tidy = P => P.filter((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 0.5 * Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const convex = P => { let s = 0; return P.every((p, i) => { const b = P[(i + 1) % P.length], c = P[(i + 2) % P.length], k = (b[0] - p[0]) * (c[1] - b[1]) - (b[1] - p[1]) * (c[0] - b[0]); if (!s) s = Math.sign(k); return Math.sign(k) === s; }); };
  facets.forEach(f => f.poly = tidy(f.poly));
  for (let i = 0; i < facets.length; i++) for (let j = i + 1; j < facets.length; j++) { const A = facets[i], B = facets[j]; if (A.g.join() !== B.g.join()) continue; let U = null;
    A.poly.forEach((p, n) => { const q = A.poly[(n + 1) % A.poly.length], m = B.poly.findIndex((b, m) => same(b, q) && same(B.poly[(m + 1) % B.poly.length], p)); if (m < 0 || U) return; const rot = (P, k) => [...P.slice(k), ...P.slice(0, k)]; U = tidy([...rot(A.poly, (n + 1) % A.poly.length), ...rot(B.poly, (m + 1) % B.poly.length).slice(1, -1)]); });
    if (U && convex(U)) { A.poly = U; facets.splice(j, 1); i = -1; break; } }
  const lines = [], E = facets.map(f => f.poly.map((p, i) => [p, f.poly[(i + 1) % f.poly.length]]));
  const lap = ([a, b], [c, e]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = q => (q[0] - a[0]) * t[0] + (q[1] - a[1]) * t[1], o = q => Math.abs((q[0] - a[0]) * t[1] - (q[1] - a[1]) * t[0]); if (L < 1 || o(c) > 1 || o(e) > 1) return null; const lo = Math.max(0, Math.min(s(c), s(e))), hi = Math.min(L, Math.max(s(c), s(e))); return hi - lo > 1 ? [lo, hi, L, t] : null; };
  facets.forEach((f, i) => { f.edges = []; for (const e of E[i]) { const L = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]); if (L < 1) continue; let open = [[0, L]]; const at = s => [e[0][0] + (e[1][0] - e[0][0]) * s / L, e[0][1] + (e[1][1] - e[0][1]) * s / L];
    facets.forEach((h, j) => { if (j === i) return; for (const o of E[j]) { const v = lap(e, o); if (!v) continue; const [lo, hi, , t] = v;
      if (h.g.join() === f.g.join()) { open = open.flatMap(([p, q]) => [[p, Math.min(q, lo)], [Math.max(p, hi), q]].filter(z => z[1] - z[0] > 1)); continue; } if (j < i) continue;
      const n = [t[1], -t[0]], c = f.poly.reduce((s, p) => s + (p[0] - e[0][0]) * n[0] + (p[1] - e[0][1]) * n[1], 0) > 0 ? -1 : 1, d = ((f.g[0] - h.g[0]) * n[0] + (f.g[1] - h.g[1]) * n[1]) * c; lines.push({ kind: d < 0 ? 'valley' : Math.abs(f.g[0] * t[0] + f.g[1] * t[1]) < 1e-6 ? 'ridge' : 'hip', a: at(lo), b: at(hi) }); } });
    f.edges.push(...open.map(([p, q]) => [at(p), at(q)])); } });
  for (let i = 0; i < lines.length; i++) for (let j = 0; j < lines.length; j++) { if (i === j || !lines[i] || !lines[j] || lines[i].kind !== lines[j].kind) continue; // 토막 난 선 잇기
    const A = lines[i], B = lines[j], L = Math.hypot(A.b[0] - A.a[0], A.b[1] - A.a[1]), t = [(A.b[0] - A.a[0]) / L, (A.b[1] - A.a[1]) / L], s = q => (q[0] - A.a[0]) * t[0] + (q[1] - A.a[1]) * t[1], o = q => Math.abs((q[0] - A.a[0]) * t[1] - (q[1] - A.a[1]) * t[0]), u = [s(B.a), s(B.b)];
    if (o(B.a) > 1 || o(B.b) > 1 || Math.min(...u) > L + 1 || Math.max(...u) < -1) continue; const pts = [A.a, A.b, B.a, B.b].sort((p, q) => s(p) - s(q)); lines[i] = { kind: A.kind, a: pts[0], b: pts[3] }; lines.splice(j, 1); i = -1; break; }
  for (const l of lines) if (l.b[0] - l.a[0] < -1 || (Math.abs(l.b[0] - l.a[0]) <= 1 && l.b[1] < l.a[1])) [l.a, l.b] = [l.b, l.a]; // 왼쪽(위) 끝부터
  const out = { facets, lines }; geomCache.set(r, out); return out;
}
/** 지붕을 평면 조각으로. cover 전체 범위에서 만든 뒤 실제 덮는 칸으로 자른다 */
function roofFaces(r, ro) {
  const c = bboxOf(r.cover), b = r.bbox, x0 = c.x, x1 = c.x + c.w, y0 = c.y, y1 = c.y + c.h, mx = b.x + b.w / 2, my = b.y + b.h / 2; let F;
  if (r.type === '박공') F = ro.ridge === 'x' ? [[[x0, y0], [x1, y0], [x1, my], [x0, my]], [[x0, my], [x1, my], [x1, y1], [x0, y1]]] : [[[x0, y0], [mx, y0], [mx, y1], [x0, y1]], [[mx, y0], [x1, y0], [x1, y1], [mx, y1]]];
  else if (r.type === '모임') { const m = Math.min(c.w, c.h) / 2, hz = c.w >= c.h, p = [x0 + m, y0 + m], q = hz ? [x1 - m, y0 + m] : [x0 + m, y1 - m]; F = hz ? [[[x0, y0], [x1, y0], q, p], [[x0, y0], p, [x0, y1]], [[x1, y0], [x1, y1], q], [[x0, y1], p, q, [x1, y1]]] : [[[x0, y0], [x1, y0], p], [[x0, y0], p, q, [x0, y1]], [[x1, y0], [x1, y1], q, p], [[x0, y1], q, [x1, y1]]]; }
  else F = [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
  return F.flatMap(f => r.cover.map(k => clip(f, k)).filter(q => q.length > 2));
}
/** 날개 지붕: 꺾이는 좌표마다 칸으로 잘라 뒤(북서) 칸부터 덮어 그리면 가림이 정확하다 */
function wingAxon(r, th, P, add) {
  const { facets } = roofGeom(r), V = facets.flatMap(f => f.poly), cuts = i => [...new Set(V.map(p => Math.round(p[i])))].sort((a, b) => a - b), xs = cuts(0), ys = cuts(1), cell = (v, L) => { let i = 0; while (i < L.length - 2 && v > L[i + 1]) i++; return i; }, z = p => r.zAt(...p) + th, out = [];
  const chop = ([a, b]) => { const L = [0, 1]; for (const [c, i] of [...xs.map(v => [v, 0]), ...ys.map(v => [v, 1])]) { const t = (c - a[i]) / (b[i] - a[i]); if (t > 1e-6 && t < 1 - 1e-6) L.push(t); } L.sort((p, q) => p - q); const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return L.slice(1).map((t, i) => [at(L[i]), at(t)]); };
  for (const f of facets) { if (r.pitch * (f.g[0] + f.g[1]) > 0.99) continue; const fill = f.g[1] < 0 ? '#dcdcd8' : f.g[0] < 0 ? '#e6e6e2' : f.g[1] > 0 ? '#c4c4bf' : '#b3b3ae';
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { let q = f.poly; for (const h of [[-1, 0, -xs[i]], [1, 0, xs[i + 1]], [0, -1, -ys[j]], [0, 1, ys[j + 1]]]) q = q && cutPoly(q, ...h); if (q) out.push([i + j, 0, q.map(a => P(...a, z(a))), { fill, stroke: fill, w: 0.3 }]); }
    for (const e of f.edges) for (const [a, b] of chop(e)) { const m = [0, 1].map(k => (a[k] + b[k]) / 2 - f.g[k] * 0.1); out.push([cell(m[0], xs) + cell(m[1], ys), 1, [P(...a, z(a)), P(...b, z(b))], { w: LW.main, close: false }]); } }
  for (const lp of r.loops) lp.forEach((a, i) => { const b = lp[(i + 1) % lp.length], S = b[0] < a[0], E = b[1] > a[1]; if (!S && !E) return; // 앞으로 보이는 처마 두께
    for (const [p, q] of chop([a, b])) { const m = [(p[0] + q[0]) / 2 - (E ? 1 : 0), (p[1] + q[1]) / 2 - (S ? 1 : 0)], k = cell(m[0], xs) + cell(m[1], ys), lo = [p, q].map(c => P(...c, r.zAt(...c))), hi = [p, q].map(c => P(...c, z(c)));
      out.push([k, 2, [lo[0], lo[1], hi[1], hi[0]], { fill: '#f7f7f4', stroke: '#f7f7f4', w: LW.hair }], [k, 3, lo, { w: LW.main, close: false }], [k, 3, hi, { w: LW.main, close: false }], ...(p === a || Math.hypot(p[0] - a[0], p[1] - a[1]) < 1 ? [[k, 3, [lo[0], hi[0]], { w: LW.main, close: false }]] : []), ...(Math.hypot(q[0] - b[0], q[1] - b[1]) < 1 ? [[k, 3, [lo[1], hi[1]], { w: LW.main, close: false }]] : [])); } });
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(o => add(o[2], o[3]));
}
/** 상자 {x,y,w,h}(종이 mm) 안에 집을 그린다 */
export function axonometric(p, d, box) {
  const items = [], add = (pts, o) => items.push({ pts, o }), P = (x, y, z) => iso(x, y, z), ro = p.house.roof;
  for (const f of d.floors) {
    const roof = d.roofs.filter(r => r.level === f.index), main = roof.find(r => r === d.mainRoof && r.type !== '평지붕'), zt = (x, y) => f.z1 + (main ? Math.max(0, main.zAt(x, y) - f.z1) : 0);
    if (f.index === 0) for (const w of faces(f)) add([P(w.x1, w.y1, 0), P(w.x2, w.y2, 0), P(w.x2, w.y2, f.z0), P(w.x1, w.y1, f.z0)], { fill: '#cfcfca', w: LW.thin });
    for (const w of faces(f)) {
      const mid = main && ((w.dir === 'h' && ro.ridge === 'y') || (w.dir === 'v' && ro.ridge === 'x')) && main.type === '박공' ? (w.dir === 'h' ? main.bbox.x + main.bbox.w / 2 : main.bbox.y + main.bbox.h / 2) : null, pt = t => w.dir === 'h' ? [t, w.at] : [w.at, t];
      const mids = main?.wings?.length > 1 ? roofGeom(main).facets.flatMap(q => q.edges.flatMap(([a, b]) => { const i = w.dir === 'h' ? 1 : 0, m = a[i] - w.at, n = b[i] - w.at; return m * n < 0 ? [a[1 - i] + (b[1 - i] - a[1 - i]) * m / (m - n)] : []; })).filter(t => t > w.a && t < w.b).sort((a, b) => b - a) : mid > w.a && mid < w.b ? [mid] : [];
      const tops = [w.b, ...mids, w.a].map(t => P(...pt(t), zt(...pt(t))));
      add([P(w.x1, w.y1, f.z0), P(w.x2, w.y2, f.z0), ...tops], { fill: w.face === 'S' ? '#fff' : '#ecece8', w: LW.main });
      for (const o of w.openings) if (o.kind !== 'open') { const c = w.dir === 'h' ? o.x : o.y, Q = (a, b, u, v, op) => add([P(...pt(a), f.z0 + u), P(...pt(b), f.z0 + u), P(...pt(b), f.z0 + v), P(...pt(a), f.z0 + v)], op), lo = o.kind === 'door' ? 0 : o.sill, a = c - o.w / 2, b = c + o.w / 2, win = o.kind === 'window';
        Q(a, b, lo, lo + o.h, { fill: win ? '#c9d3d8' : '#b9b3a8', w: LW.thin }); if (win && o.w >= 1200) Q(a, c, lo, lo + o.h, { w: LW.thin }); }
    }
    for (const r of roof) {
      if (r.type === '평지붕') { for (const lp of r.loops) { const top = r.z0 + r.parapet, inn = insetLoop(lp, 200); // 난간벽: 앞면 + 윗면 + 안쪽 바닥
          lp.forEach((a, i) => { const b = lp[(i + 1) % lp.length]; if ((b[0] - a[0]) < 0 || (b[1] - a[1]) > 0) add([P(...a, r.z0), P(...b, r.z0), P(...b, top), P(...a, top)], { fill: b[1] > a[1] ? '#ecece8' : '#fff', w: LW.main }); });
          add(lp.map(q => P(...q, top)), { fill: '#fff', w: LW.main }); add(inn.map(q => P(...q, top)), { fill: '#d5d5d0', w: LW.thin }); } continue; }
      const th = 220, zz = (x, y) => r.zAt(x, y) + th; if (r.wings?.length > 1) { wingAxon(r, th, P, add); continue; }
      const depth = q => q.reduce((s, a) => s + a[0] + a[1], 0) / q.length;
      const faces = roofFaces(r, ro).sort((a, b) => depth(a) - depth(b)); for (const q of faces) { const c = [0, 1].map(k => q.reduce((s, a) => s + a[k], 0) / q.length), dzx = r.zAt(c[0] + 10, c[1]) - r.zAt(c[0] - 10, c[1]), dzy = r.zAt(c[0], c[1] + 10) - r.zAt(c[0], c[1] - 10); if (dzx + dzy > 19.8) continue; // 뒤로 넘어간 면은 안 보인다
        add(q.map(a => P(...a, zz(...a))), { fill: dzy < 0 ? '#c4c4bf' : dzx < 0 ? '#b3b3ae' : '#dcdcd8', w: LW.main }); }
      for (const lp of r.loops) lp.forEach((a, i) => { const b = lp[(i + 1) % lp.length]; if (!((b[0] - a[0]) < 0 || (b[1] - a[1]) > 0)) return; const v = b[1] > a[1], m = r.type === '박공' ? (v ? (ro.ridge === 'x' ? r.bbox.y + r.bbox.h / 2 : null) : (ro.ridge === 'y' ? r.bbox.x + r.bbox.w / 2 : null)) : null; // 처마 두께(앞으로 보이는 변)
        const u = v ? 1 : 0, S = [a, ...(m != null && (m - a[u]) * (m - b[u]) < 0 ? [v ? [a[0], m] : [m, a[1]]] : []), b]; add([...S.map(q => P(...q, r.zAt(...q))), ...[...S].reverse().map(q => P(...q, zz(...q)))], { fill: '#f7f7f4', w: LW.main }); });
    }
  }
  if (!items.length) return '';
  const X = items.flatMap(i => i.pts.map(q => q[0])), Y = items.flatMap(i => i.pts.map(q => q[1])), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, k = Math.min(box.w / w, box.h / h), ox = box.x + (box.w - w * k) / 2, oy = box.y + (box.h - h * k) / 2;
  return items.map(i => poly(i.pts.map(q => [ox + (q[0] - x0) * k, oy + (q[1] - y0) * k]), i.o)).join('');
}
