// 껍데기: 기초, 바닥판, 외벽·내벽(개구부 뚫림), 박공벽, 벽지·타일면, 천장. 입력 mm → 출력 m.
import { SYSTEMS, systemLayers, ROOM_TYPES, unionRects } from '../core/model.js';
import { manyUnits } from '../drawings/units.js';
import { innerRect, stairSpec } from '../drawings/plan-parts.js';
import { liftHoles } from '../engine/lift.js';
import { liftPits } from './lift.js';
import { S, ST, grow } from './geo.js';
const K = 1 / 1000;

/** 구조방식별 벽 띠: 바깥 껍질(마감+단열) / 몸통(뼈대+안쪽 판), 뼈대 중심 위치 */
export function wallSpec(system, climate) {
  const L = systemLayers(system, climate), t = L.reduce((s, l) => s + l[1], 0), at = L.findIndex(l => /스터드|콘크리트|시멘트벽돌/.test(l[0])), ts = L.slice(0, at).reduce((s, l) => s + l[1], 0), st = L[at][1], ti = SYSTEMS[system].int.reduce((s, l) => s + l[1], 0), si = SYSTEMS[system].int[1][1];
  const light = /목구조|경량철골/.test(system); return { t, ts, st, ti, si, light, wood: system === '목구조', steel: system === '경량철골', rc: system === '철근콘크리트', brick: system === '조적', split: t / 2 - ts, mid: t / 2 - ts - st / 2, slab: SYSTEMS[system].slab };
}
const KIND = n => /외장|치장/.test(n) ? ['skin', ST.clad] : /통기|방수|공기/.test(n) ? null : /스터드/.test(n) ? ['batt', ST.interior] : /단열/.test(n) ? ['eps', ST.insul] : /OSB/.test(n) ? ['osb', ST.sheath] : /콘크리트/.test(n) ? ['conc', ST.sheath] : /벽돌/.test(n) ? ['block', ST.frame] : ['gyp', ST.interior];
/** 단계별 재질표 */
export function wallMats(W) {
  return W.light ? { skin: S([3, 'osb'], [4, 'wrap'], [6, 'eps'], [7, 'ext']), back: S([3, 'osb'], [9, null]), core: S([9, 'gyp']), int: S([9, 'gyp']) }
    : W.rc ? { skin: S([6, 'eps'], [7, 'ext']), core: S([2, 'form'], [3, 'conc'], [9, 'gyp']), int: S([2, 'form'], [3, 'conc'], [9, 'gyp']) }
    : { skin: S([6, 'eps'], [7, 'ext']), core: S([1, 'block'], [9, 'gyp']), int: S([1, 'block'], [9, 'gyp']) };
}

/** 외곽선 → 외벽 줄. 안쪽이 오른손 쪽, 바깥 법선 n. c0/c1 모서리 볼록(+)·오목(-) */
export function runsOf(loops, walls = []) {
  const out = []; for (const lp of loops) lp.forEach((p, i) => {
    const n = lp.length, q = lp[(i + 1) % n], pp = lp[(i + n - 1) % n], qq = lp[(i + 2) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 1) return;
    const dx = Math.sign(q[0] - p[0]), dy = Math.sign(q[1] - p[1]), h = !!dx, c0 = Math.sign((p[0] - pp[0]) * dy - (p[1] - pp[1]) * dx), c1 = Math.sign(dx * (qq[1] - q[1]) - dy * (qq[0] - q[0]));
    const holes = walls.filter(w => w.ext && w.dir === (h ? 'h' : 'v') && w.at === (h ? p[1] : p[0])).flatMap(w => w.openings.map(o => { const c = ((h ? o.x : o.y) - (h ? p[0] : p[1])) * (h ? dx : dy); return { o, w, s0: c - o.w / 2, s1: c + o.w / 2 }; })).filter(e => e.s1 > 0 && e.s0 < len);
    out.push({ p, dx, dy, nx: dy, ny: -dx, len, c0, c1, holes });
  }); return out;
}
/** 벽 좌표(s 따라, d 바깥으로, z 위로 mm) → 세계 좌표 m */
export const at = (r, s, d, z) => [(r.p[0] + r.dx * s + r.nx * d) * K, z * K, (r.p[1] + r.dy * s + r.ny * d) * K];
export const rbox = (g, r, s0, s1, d0, d1, z0, z1, skip) => { const a = at(r, s0, d0, z0), b = at(r, s1, d1, z1); g.box(a[0], a[1], a[2], b[0], b[1], b[2], skip); };
/** 띠의 시작·끝: 모서리에서 바람개비처럼 맞물려 겹치지 않는다. b=바깥, a=안쪽 */
export const span = (r, b, a) => [r.c0 > 0 ? -b : r.c0 < 0 ? a : 0, r.len + (r.c1 > 0 ? a : r.c1 < 0 ? -b : 0)];
/** 구멍 뚫린 띠 벽. outer/inner/edge 바구니에 앞면·뒷면·옆면을 나눠 담는다 */
export function band(r, b, a, z0, z1, holes, outer, inner, edge, [s0, s1] = span(r, b, a)) {
  const hs = holes.map(h => ({ x: Math.max(s0, h.x), y: Math.max(z0, h.y), w: 0, h: 0, x1: Math.min(s1, h.x + h.w), y1: Math.min(z1, h.y + h.h) })).filter(h => h.x1 > h.x && h.y1 > h.y).map(h => ({ x: h.x, y: h.y, w: h.x1 - h.x, h: h.y1 - h.y }));
  const rs = unionRects([{ x: s0, y: z0, w: s1 - s0, h: z1 - z0 }], hs), n = [r.nx, 0, r.ny], t = [r.dx, 0, r.dy], neg = v => v.map(c => -c), q = (g, pts, nn) => g && g.face(pts.map(p => at(r, ...p)), nn);
  // 조각을 0.9mm씩 겹쳐 이음매로 뒤가 비치는 점을 막는다
  for (const { x: X, y: Y, w: U, h: V } of rs) { const e = .9, x = X - e, y = Y - e, w = U + 2 * e, h = V + 2 * e; q(outer, [[x, b, y], [x + w, b, y], [x + w, b, y + h], [x, b, y + h]], n); q(inner, [[x, a, y], [x + w, a, y], [x + w, a, y + h], [x, a, y + h]], neg(n));
    if (Y + V >= z1 - 1) q(edge, [[x, a, z1], [x + w, a, z1], [x + w, b, z1], [x, b, z1]], [0, 1, 0]); if (Y <= z0 + 1) q(edge, [[x, a, z0], [x + w, a, z0], [x + w, b, z0], [x, b, z0]], [0, -1, 0]); }
  q(edge, [[s0, a, z0], [s0, b, z0], [s0, b, z1], [s0, a, z1]], neg(t)); q(edge, [[s1, a, z0], [s1, b, z0], [s1, b, z1], [s1, a, z1]], t);
  for (const { x, y, w, h } of hs) { q(edge, [[x, a, y], [x, b, y], [x, b, y + h], [x, a, y + h]], t); q(edge, [[x + w, a, y], [x + w, b, y], [x + w, b, y + h], [x + w, a, y + h]], neg(t));
    if (y + h < z1) q(edge, [[x, a, y + h], [x + w, a, y + h], [x + w, b, y + h], [x, b, y + h]], [0, -1, 0]); if (y > z0) q(edge, [[x, a, y], [x + w, a, y], [x + w, b, y], [x, b, y]], [0, 1, 0]); }
  return rs;
}
/** 지붕 아래 벽 윗선 [[s,높이]]: 꺾이는 점을 모두 포함 */
export function profile(r, roof, d, z1, [s0, s1]) {
  const b = roof.bbox, X = s => r.p[0] + r.dx * s + r.nx * d, Y = s => r.p[1] + r.dy * s + r.ny * d, h = !!r.dx, c = h ? Y(0) : X(0), l = h ? c - b.y : c - b.x, m = h ? b.y + b.h - c : b.x + b.w - c, o = h ? b.x : b.y, e = h ? b.x + b.w : b.y + b.h;
  const ks = [(o + e) / 2, ...(roof.type === '모임' ? [o + l, o + m, e - l, e - m] : [])].map(v => (v - (h ? r.p[0] : r.p[1])) * (h ? r.dx : r.dy));
  return [...new Set([s0, 0, ...ks, r.len, s1])].filter(s => s >= s0 && s <= s1).sort((p, q) => p - q).map(s => [s, Math.max(0, roof.zAt(X(s), Y(s)) - z1)]);
}
export function trap(r, b, a, z1, pf, outer, inner, edge) {
  const n = [r.nx, 0, r.ny], neg = n.map(v => -v), q = (g, pts, nn) => g && g.face(pts.map(p => at(r, ...p)), nn);
  for (let i = 0; i < pf.length - 1; i++) { const [u, h] = pf[i], [v, k] = pf[i + 1]; if (h + k < 2 || v - u < 1) continue; q(outer, [[u, b, z1], [v, b, z1], [v, b, z1 + k], [u, b, z1 + h]], n); q(inner, [[u, a, z1], [v, a, z1], [v, a, z1 + k], [u, a, z1 + h]], neg);
    if (edge) { const L = Math.hypot(v - u, k - h), t = [-(k - h) / L * r.dx, (v - u) / L, -(k - h) / L * r.dy]; q(edge, [[u, a, z1 + h], [v, a, z1 + k], [v, b, z1 + k], [u, b, z1 + h]], t); q(edge, [[u, a, z1], [v, a, z1], [v, b, z1], [u, b, z1]], [0, -1, 0]); } }
  if (edge) { const f = pf[0], l = pf.at(-1), t = [r.dx, 0, r.dy]; if (f[1] > 1) q(edge, [[f[0], a, z1], [f[0], b, z1], [f[0], b, z1 + f[1]], [f[0], a, z1 + f[1]]], t.map(v => -v)); if (l[1] > 1) q(edge, [[l[0], a, z1], [l[0], b, z1], [l[0], b, z1 + l[1]], [l[0], a, z1 + l[1]]], t); }
}
const stackLayers = (system, climate) => { const L = systemLayers(system, climate); let o = L.reduce((s, l) => s + l[1], 0) / 2; return L.map(([n, t]) => { const v = { k: KIND(n), b: o, a: o - t }; o -= t; return v; }).filter(v => v.k); };

/** 계단이 지나가려고 윗층 바닥에 뚫는 구멍(집 좌표 mm) */
export function stairHole(room, f) {
  const I = innerRect(room, f), sp = stairSpec(room, I, f.height), vert = I.h >= I.w, L = vert ? I.h : I.w, W = vert ? I.w : I.h, m2 = sp.n - 2 - (Math.ceil(sp.n / 2) - 1), u0 = sp.turn ? Math.max(0, L - W / 2 - m2 * sp.tread) : 0;
  return vert ? { x: I.x, y: I.y, w: I.w, h: I.h - u0 } : { x: I.x + u0, y: I.y, w: I.w - u0, h: I.h };
}
export function floorHoles(d) {
  return d.floors.map((f, i) => { const low = d.floors[i - 1], v = f.rooms.filter(r => ROOM_TYPES[r.type]?.noArea).map(r => innerRect(r, f)); return i ? [...v, ...liftHoles(d, i), ...low.rooms.filter(r => r.type === 'stairs').map(r => stairHole(r, low))] : []; });
}

export function buildShell(P, project, d) {
  const sys = project.house.system, W = wallSpec(sys, project.site.climate), M = wallMats(W), layers = stackLayers(sys, project.site.climate), holes = floorHoles(d), pub = new Set((manyUnits(d) || []).filter(u => u.kind === 'common').flatMap(u => u.rooms.map(r => r.id))), top = d.floors.length - 1, main = d.mainRoof, F = project.house.foundation, B = (g, r, z0, z1, skip) => g.box(r.x * K, z0 * K, r.y * K, (r.x + r.w) * K, z1 * K, (r.y + r.h) * K, skip), porches = [];
  /* 기초 */
  const f0 = d.floors[0], z0 = f0?.z0 ?? 0, zc = z0 - 130, off = W.split;
  if (f0?.rects.length) {
    const g = P.g('foundation', 0, S([0, 'conc'])), sd = P.solid('conc', 'foundation', 0, 0), th = F.thick || 300, pits = liftPits(d), all = unionRects(grow(f0.rects, off), pits), strip = F.type === '줄기초';
    for (const q of all) { B(g, q, zc - (strip ? 150 : th), zc); B(sd, q, zc - (strip ? 150 : th), zc); }
    const rib = [...unionRects(grow(f0.rects, off), unionRects(shrink(f0, off, 350)))]; for (const q of rib) { B(g, q, -F.depth, zc - (strip ? 150 : th)); B(sd, q, -F.depth, zc - (strip ? 150 : th)); }
    if (strip) for (const w of f0.walls) { const q = w.dir === 'h' ? { x: w.a - 300, y: w.at - 300, w: w.len + 600, h: 600 } : { x: w.at - 300, y: w.a - 300, w: 600, h: w.len + 600 }; B(sd, q, -F.depth - 250, -F.depth); if (!w.ext) { const s = w.dir === 'h' ? { x: w.a, y: w.at - 100, w: w.len, h: 200 } : { x: w.at - 100, y: w.a, w: 200, h: w.len }; B(sd, s, -F.depth, zc - 150); } }
    const pl = P.g('foundation', 0, S([ST.clad, 'conc'])); for (const r of runsOf(f0.loops)) band(r, W.t / 2 - 28, off, -300, zc + 20, [], pl, null, pl);
    if (W.light) { const bo = P.g('frame', 0, S([0, 'bolt'], [3, null])); for (const r of runsOf(f0.loops)) for (let s = 300; s < r.len; s += 1200) { const a = at(r, s, W.mid, zc); bo.cyl(a[0], a[1], a[2], a[1] + .09, .008); } }
    const on = P.solid('gyp', 'floor', 0); for (const q of unionRects(grow(f0.rects, -W.t / 2 + W.ts), pits)) B(on, q, zc, z0);
  }
  /* 층별 벽·바닥·천장 */
  d.floors.forEach((f, i) => {
    if (!f.rooms.length) return; const zb = i ? f.z0 : f.z0 - 130, runs = runsOf(f.loops, f.walls), sk = P.g('wallskin', i, M.skin), co = P.g('wallcore', i, M.core), bk = M.back && P.g('wallskin', i, M.back);
    for (const r of runs) { P.key = `${i}x${runs.indexOf(r)}`; const hs = r.holes.map(({ o, s0, s1 }) => ({ x: s0, y: f.z0 + (o.sill || 0), w: s1 - s0, h: o.h }));
      band(r, W.t / 2, W.split, zb, f.z1, hs, sk, bk, sk); band(r, W.split, -W.t / 2, zb, f.z1, hs, W.light ? null : co, co, co);
      for (const l of layers) { const g = P.solid(l.k[0], 'wall', i, l.k[1]), sp = span(r, l.b, l.a), rs = unionRects([{ x: sp[0], y: zb, w: sp[1] - sp[0], h: f.z1 - zb }], hs); for (const q of rs) rbox(g, r, q.x, q.x + q.w, l.a, l.b, q.y, q.y + q.h); }
      if (i === top && main && main.type !== '평지붕') { const a = P.g('gable', i, M.skin), b = P.g('gable', i, M.core), k = M.back && P.g('gable', i, M.back); trap(r, W.t / 2, W.split, f.z1, profile(r, main, W.t / 2, f.z1, span(r, W.t / 2, W.split)), a, k, a); trap(r, W.split, -W.t / 2, f.z1, profile(r, main, W.split, f.z1, span(r, W.split, -W.t / 2)), W.light ? null : b, b, b);
        for (const l of layers) { const s = P.solid(l.k[0], 'gable', i, l.k[1]); trap(r, l.b, l.a, f.z1, profile(r, main, l.b, f.z1, span(r, l.b, l.a)), s, s, s); } } }
    interiorWalls(P, f, i, W, M, sys); P.key = null;
    // 바닥판
    if (i) { const rs = unionRects(grow(f.rects, W.split), holes[i]); const g = W.light ? P.g('floor', i, S([1, 'osb'], [9, null])) : P.g('floor', i, S([2, 'form'], [3, 'conc'], [9, null])), fin = P.g('floor', i, S([9, 'base'])), sd = P.solid(W.light ? 'joist' : 'conc', 'floor', i, W.light ? 1 : 3);
      for (const q of rs) { B(g, q, W.light ? f.z0 - 30 : f.z0 - W.slab, f.z0 - 6); B(fin, q, f.z0 - W.slab, f.z0 - 6); B(sd, q, f.z0 - W.slab, f.z0 - 6); }
      const low = d.floors[i - 1], hang = unionRects(grow(f.rects, W.t / 2 - 10), grow(low.rects, W.t / 2)); for (const q of hang) B(P.g('floor', i, S([ST.clad, 'soffit'])), q, f.z0 - W.slab - 30, f.z0 - 40); }
    for (const r of f.rooms) { const I = innerRect(r, f), lift = r.type === 'lift', wet = ROOM_TYPES[r.type]?.wet, hv = ROOM_TYPES[r.type]?.noArea, up = holes[i + 1] || [], tall = up.some(h => h.x < I.x + I.w - 1 && h.x + h.w > I.x + 1 && h.y < I.y + I.h - 1 && h.y + h.h > I.y + 1);
      const drop = r.type === 'entry' ? -40 : wet && r.type === 'bath' ? -20 : 0; if (!hv) { const fl = P.g('floor', i, wet ? 'wet' : r.type === 'entry' || r.type === 'shop' || r.type === 'office' ? 'entry' : r.type === 'core' || r.type === 'stairs' && pub.has(r.id) ? 'granite' : 'floor'); for (const q of unionRects([r], i ? holes[i] : lift ? liftPits(d) : [])) fl.face([[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]].map(p => [p[0] * K, (f.z0 + 2 + (i ? 0 : drop)) * K, p[1] * K]), [0, 1, 0]);
        const st = P.g('floor', i, 'base'); if (!i && drop) for (const o of thresholds(f, r)) B(st, o, f.z0 - 60, f.z0 + 6); }
      if (lift) { panels(P, f, i, r, I, false, f.height, 'conc'); continue; } // 승강로는 천장·등 없이 위아래로 뚫려 있다
      const c = P.g('ceiling', i, 'ceil'), cs = P.solid('gyp', 'ceiling', i); for (const q of unionRects([r], up)) { B(c, q, f.z0 + f.ceiling, f.z0 + f.ceiling + 12); } if (!hv || i === top) for (const q of unionRects([I], up)) B(cs, q, f.z0 + f.ceiling, f.z0 + f.ceiling + 22);
      if (tall) for (const h of up) { if (h.x + h.w <= I.x || h.x >= I.x + I.w || h.y + h.h <= I.y || h.y >= I.y + I.h) continue; const g = P.g('ceiling', i, 'base'), a = (f.z0 + f.ceiling) * K, b = f.z1 * K, x0 = h.x * K, x1 = (h.x + h.w) * K, y0 = h.y * K, y1 = (h.y + h.h) * K; g.face([[x0, a, y0], [x0, b, y0], [x0, b, y1], [x0, a, y1]], [1, 0, 0]); g.face([[x1, a, y0], [x1, b, y0], [x1, b, y1], [x1, a, y1]], [-1, 0, 0]); g.face([[x0, a, y0], [x1, a, y0], [x1, b, y0], [x0, b, y0]], [0, 0, 1]); g.face([[x0, a, y1], [x1, a, y1], [x1, b, y1], [x0, b, y1]], [0, 0, -1]); }
      if ((!hv || i === top) && r.type !== 'kitchen') { const cx = r.x + r.w / 2, cy = r.y + r.h / 2, big = r.w * r.h > 12e6 ? .3 : .17; if (!up.some(h => cx > h.x && cx < h.x + h.w && cy > h.y && cy < h.y + h.h)) P.g('ceiling', i, 'lamp').cyl(cx * K, (f.z0 + f.ceiling) * K - .035, cy * K, (f.z0 + f.ceiling) * K, big, big, 28); }
      panels(P, f, i, r, I, wet, tall ? f.height : f.ceiling); }
    if (!i) for (const r of runs) for (const { o, s0, s1 } of r.holes) if (o.kind === 'door' && !/미서기|슬라이/.test(o.style)) { // 현관 앞 디딤단
      const g = P.g('outside', 0, S([9, 'paver'])), t = W.t / 2, H = f.z0 - 60, n = Math.max(0, Math.ceil(H / 180) - 1), m = (s0 + s1) / 2, hw = Math.max(800, (s1 - s0) / 2 + 300), list = []; if (H < 60) continue;
      for (let j = 0; j <= n; j++) { const e = t + 1200 + j * 300, z = H * (n + 1 - j) / (n + 1); rbox(g, r, m - hw, m + hw, j ? t + 1200 + (j - 1) * 300 : W.split, e, 0, z); const a = at(r, m - hw, t - 200, 0), b = at(r, m + hw, e, 0); list.push({ x: Math.min(a[0], b[0]), y: Math.min(a[2], b[2]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[2] - b[2]), z: z * K }); }
      porches.push({ list: list.reverse(), c: at(r, m, t + 1200 + n * 300, 0), n: [r.nx, r.ny], hw: hw * K }); }
  });
  return { W, holes, porches };
}
/** 외벽 중심선 둘레 띠를 빼서 안쪽으로 오므린다(기초 밑 턱의 안쪽 선) */
function shrink(f, off, inset) { const e = inset - off; return unionRects(f.rects, f.walls.filter(w => w.ext).map(w => w.dir === 'h' ? { x: w.a - e, y: w.at - e, w: w.len + 2 * e, h: 2 * e } : { x: w.at - e, y: w.a - e, w: 2 * e, h: w.len + 2 * e })); }
/** 현관·욕실 문턱 자리 */
const thresholds = (f, r) => f.walls.filter(w => w.rooms.includes(r.id)).flatMap(w => w.openings.filter(o => o.kind !== 'window').map(o => w.dir === 'h' ? { x: o.x - o.w / 2, y: w.at - w.thick / 2, w: o.w, h: w.thick } : { x: w.at - w.thick / 2, y: o.y - o.w / 2, w: w.thick, h: o.w }));

/* 내벽: 만나는 모서리마다 길이를 맞춘다 */
export function trimmed(f, w) {
  const end = (c, s) => { const px = w.dir === 'h' ? c : w.at, py = w.dir === 'h' ? w.at : c, on = q => q !== w && (q.dir === 'h' ? Math.abs(q.at - py) < 1 && px >= q.a - 1 && px <= q.b + 1 : Math.abs(q.at - px) < 1 && py >= q.a - 1 && py <= q.b + 1), near = f.walls.filter(on), ext = near.find(q => q.ext);
    if (ext) return c - s * ext.thick / 2; const has = (dir, lo) => near.some(q => q.dir === dir && (lo ? q.a < (dir === 'h' ? px : py) - 1 : q.b > (dir === 'h' ? px : py) + 1)), L = has('h', 1), R = has('h', 0), U = has('v', 1), D = has('v', 0), t = w.thick / 2;
    if (L && R) return w.dir === 'h' ? c : c - s * t; if (U && D) return w.dir === 'v' ? c : c - s * t;
    return w.dir === 'h' ? (U || D ? c + s * t : c) : (L || R ? c - s * t : c); };
  return [end(w.a, -1), end(w.b, 1)];
}
function interiorWalls(P, f, i, W, M, sys) {
  const g = P.g('wallint', i, M.int), IL = SYSTEMS[sys].int, T = IL.reduce((s, l) => s + l[1], 0);
  for (const w of f.walls) if (!w.ext) { P.key = P.walls.of.get(w); const [a, b] = trimmed(f, w), r = w.dir === 'h' ? { p: [0, w.at], dx: 1, dy: 0, nx: 0, ny: -1, len: b } : { p: [w.at, 0], dx: 0, dy: 1, nx: 1, ny: 0, len: b }, zt = f.z1 - (W.light ? 0 : 5), hs = w.openings.map(o => { const c = w.dir === 'h' ? o.x : o.y; return { x: c - o.w / 2, y: f.z0 + (o.sill || 0) - (o.sill ? 0 : 200), w: o.w, h: o.h + (o.sill ? 0 : 200) }; });
    const rs = band(r, T / 2, -T / 2, f.z0 - (i ? 6 : 130), zt, hs, g, g, g, [a, b]); let o = T / 2; for (const [n, t] of IL) { const k = KIND(n) || ['gyp', 9], s = P.solid(/스터드/.test(n) ? 'batt' : k[0], 'wall', i, k[1]); for (const q of rs) rbox(s, r, q.x, q.x + q.w, o - t, o, q.y, q.y + q.h); o -= t; } }
}
/** 방 안에서 보이는 벽면(벽지·타일)과 걸레받이 */
function panels(P, f, i, r, I, wet, H, only) {
  const g = P.g('finish', i, only || (wet ? 'wetwall' : 'paper')), base = P.g('finish', i, 'base');
  for (const w of f.walls) for (const k of [0, 1]) { if (w.rooms[k] !== r.id) continue; P.key = P.walls.of.get(w); const h = w.dir === 'h', lo = h ? I.x : I.y, hi = h ? I.x + I.w : I.y + I.h, a = Math.max(w.a, lo), b = Math.min(w.b, hi); if (b - a < 1) continue;
    const s = k ? 1 : -1, face = w.at + s * w.thick / 2, P3 = (u, z, e = 3) => h ? [u * K, z * K, (face + s * e) * K] : [(face + s * e) * K, z * K, u * K], n = h ? [0, 0, s] : [s, 0, 0], z0 = f.z0 - 50, hs = w.openings.map(o => { const c = h ? o.x : o.y; return { x: c - o.w / 2, y: o.sill ? f.z0 + o.sill : z0, w: o.w, h: o.sill ? o.h : o.h + 50 }; });
    for (const q of unionRects([{ x: a, y: z0, w: b - a, h: H + 50 }], hs)) g.face([P3(q.x, q.y), P3(q.x + q.w, q.y), P3(q.x + q.w, q.y + q.h), P3(q.x, q.y + q.h)], n);
    if (!wet && !only) for (const q of unionRects([{ x: a, y: f.z0, w: b - a, h: 80 }], hs.filter(o => o.y < f.z0 + 80).map(o => ({ ...o, x: o.x - 50, w: o.w + 100, y: f.z0 - 60, h: 400 })))) { const p = P3(q.x, f.z0, 0), e = P3(q.x + q.w, f.z0 + 80, 13); base.box(...p, ...e); } }
  P.key = null;
}
