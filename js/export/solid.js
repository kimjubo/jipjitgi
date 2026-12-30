// 입체로 내보내기 전 기하: 벽 모서리 정리, 바닥 영역, 지붕면, 지붕 밑 벽 윗선. 단위 mm, 집 좌표(x 동, y 남). DOM 없음.
import { unionRects, outlineLoops, polyArea, ROOM_TYPES } from '../core/model.js';
import { cutPoly, roofGeom } from '../drawings/axon.js';
import { innerRect, stairSpec } from '../drawings/plan-parts.js';
import { liftHoles } from '../engine/lift.js';

export const grow = (rs, d) => rs.map(r => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d }));
export const wallBox = (w, a = w.a, b = w.b, t = w.thick) => w.dir === 'h' ? { x: a, y: w.at - t / 2, w: b - a, h: t } : { x: w.at - t / 2, y: a, w: t, h: b - a };

/** 벽끼리 겹치지도 비지도 않게 양 끝을 옮긴 [a, b]. 지나가는 벽이 이기고, ㄱ자 모서리는 동서 벽이 모서리를 가져간다. 외벽이 있으면 외벽끼리 먼저 정한다 */
export function trimWall(w, walls) {
  const end = (c, s) => {
    const x = w.dir === 'h' ? c : w.at, y = w.dir === 'h' ? w.at : c, near = walls.filter(q => q !== w && (q.dir === 'h' ? Math.abs(q.at - y) < 1 && x >= q.a - 1 && x <= q.b + 1 : Math.abs(q.at - x) < 1 && y >= q.a - 1 && y <= q.b + 1));
    const ext = near.filter(q => q.ext), group = ext.length ? ext : near, t = dir => Math.max(0, ...group.filter(q => q.dir === dir).map(q => q.thick / 2)), other = w.dir === 'h' ? 'v' : 'h';
    if (!w.ext && ext.length) return c - s * (t(other) || 0); // 내벽은 외벽 면에서 멈춘다
    const all = [...group, w], through = dir => { const p = dir === 'h' ? x : y, l = all.filter(q => q.dir === dir); return l.some(q => q.a < p - 1) && l.some(q => q.b > p + 1); };
    const win = through('h') ? 'h' : through('v') ? 'v' : null; if (win) return win === w.dir ? c : c - s * t(win); // 십자로 만나면 동서 벽이 지나간다
    return w.dir === 'h' ? c + s * t('v') : c - s * t('h');
  };
  return [end(w.a, -1), end(w.b, 1)];
}

const inside = (p, lp) => { let c = false; lp.forEach((a, i) => { const b = lp[(i + 1) % lp.length]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }); return c; };
const signed = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
/** 직사각형 묶음(빼기 포함) → [{outer, holes}] */
export function regions(rects, minus = []) {
  const loops = outlineLoops(rects.filter(r => r.w > 0 && r.h > 0), minus.filter(r => r.w > 0 && r.h > 0)), outer = loops.filter(l => signed(l) > 0).map(l => ({ outer: l, holes: [] }));
  for (const l of loops.filter(l => signed(l) < 0)) { const [a, b] = l, n = [Math.sign(b[1] - a[1]), -Math.sign(b[0] - a[0])], q = [(a[0] + b[0]) / 2 + n[0], (a[1] + b[1]) / 2 + n[1]], o = outer.filter(r => inside(q, r.outer)).sort((p, q) => polyArea(p.outer) - polyArea(q.outer))[0]; o?.holes.push(l); }
  return outer;
}
export const regionArea = R => R.reduce((s, r) => s + polyArea(r.outer) - r.holes.reduce((t, h) => t + polyArea(h), 0), 0);

/** 윗층 바닥에 뚫린 자리: 오픈 방 + 아래층 계단이 올라오는 구멍(3D와 같은 규칙) */
export function floorHoles(d, i) {
  const f = d.floors[i], low = d.floors[i - 1]; if (!low) return [];
  return [...f.rooms.filter(r => ROOM_TYPES[r.type]?.noArea).map(r => innerRect(r, f)), ...liftHoles(d, i), ...low.rooms.filter(r => r.type === 'stairs').map(r => {
    const I = innerRect(r, low), sp = stairSpec(r, I, low.height), vert = I.h >= I.w, L = vert ? I.h : I.w, W = vert ? I.w : I.h, m2 = sp.n - 2 - (Math.ceil(sp.n / 2) - 1), u = sp.turn ? Math.max(0, L - W / 2 - m2 * sp.tread) : 0;
    return vert ? { x: I.x, y: I.y, w: I.w, h: I.h - u } : { x: I.x + u, y: I.y, w: I.w - u, h: I.h }; })].filter(r => r.w > 1 && r.h > 1);
}

/** 경사지붕 면 조각 [{poly, g:오르막 방향}] */
export function roofFacets(roof, ro) {
  if (roof.wings?.length > 1) return roofGeom(roof).facets.map(f => ({ poly: f.poly, g: f.g }));
  const b = roof.bbox, low = { S: [0, -1], N: [0, 1], E: [-1, 0], W: [1, 0] }, all = [[1, 0, -b.x], [-1, 0, b.x + b.w], [0, 1, -b.y], [0, -1, b.y + b.h]]; // 높이 = g·p + c
  const planes = roof.type === '박공' ? (ro.ridge === 'x' ? all.slice(2) : all.slice(0, 2)) : roof.type === '모임' ? all : [[...(low[ro.low] || low.S), 0]], out = [];
  for (const a of planes) for (const q of roof.cover) { let p = [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]]; for (const c of planes) if (c !== a && p) p = cutPoly(p, a[0] - c[0], a[1] - c[1], c[2] - a[2]); if (p) out.push({ poly: p, g: [a[0], a[1]] }); }
  return out;
}

/** 경사지붕 밑 벽 윗선 [[벽을 따라 잰 자리, 높이 z]]. 벽 양쪽 면 중 낮은 쪽에 맞춰 지붕을 뚫지 않는다. cap=넘지 않을 높이 */
export function wallTop(w, [a, b], roof, facets, drop, cap = Infinity) {
  const h = w.dir === 'h', k = h ? 1 : 0, lines = [w.at - w.thick / 2, w.at, w.at + w.thick / 2], cuts = [a, b];
  for (const f of facets) f.poly.forEach((p, i) => { const q = f.poly[(i + 1) % f.poly.length]; for (const at of lines) { const u = p[k] - at, v = q[k] - at; if (Math.abs(u) < .5) cuts.push(p[1 - k]); if (u * v < 0) cuts.push(p[1 - k] + (q[1 - k] - p[1 - k]) * u / (u - v)); } });
  const ts = [...new Set(cuts.map(t => Math.round(t * 100) / 100))].filter(t => t >= a && t <= b).sort((p, q) => p - q).filter((t, i, l) => !i || t - l[i - 1] > .6);
  const z = t => Math.min(...[lines[0], lines[2]].map(at => roof.zAt(...(h ? [t, at] : [at, t])))) - drop, raw = [];
  ts.forEach((t, i) => { if (!i || i === ts.length - 1) return raw.push([t, z(t)]); const l = z(t - .5), r = z(t + .5); Math.abs(l - r) > 5 ? raw.push([t, l], [t, r]) : raw.push([t, z(t)]); });
  const pts = []; raw.forEach((p, i) => { const o = raw[i - 1]; if (o && (o[1] - cap) * (p[1] - cap) < 0) pts.push([o[0] + (p[0] - o[0]) * (cap - o[1]) / (p[1] - o[1]), cap]); pts.push([p[0], Math.min(p[1], cap)]); });
  return pts.filter((p, i) => { const o = pts[i - 1], n = pts[i + 1]; return !o || !n || Math.abs((n[0] - o[0]) * (p[1] - o[1]) - (p[0] - o[0]) * (n[1] - o[1])) > .05 * Math.hypot(n[0] - o[0], n[1] - o[1]); });
}

/** 평지붕 난간벽 토막(벽과 같은 모양의 객체). 윗층 벽에 붙는 구간은 뺀다. ext:false 라서 trimWall 에 윗층 벽을 같이 주면 그 벽 면에서 멈춘다 */
export function parapets(roof, upper, thick) {
  const segs = outlineLoops(roof.rects).flatMap(lp => lp.map((p, i) => { const q = lp[(i + 1) % lp.length], h = p[1] === q[1], k = h ? 0 : 1; return { dir: h ? 'h' : 'v', at: p[1 - k], a: Math.min(p[k], q[k]), b: Math.max(p[k], q[k]), thick, ext: false, face: h ? (q[0] > p[0] ? 'N' : 'S') : (q[1] > p[1] ? 'E' : 'W') }; })), out = [];
  for (const s of segs) { let list = [[s.a, s.b]]; for (const r of upper || []) { const h = s.dir === 'h', [lo, hi, a, b] = h ? [r.y, r.y + r.h, r.x, r.x + r.w] : [r.x, r.x + r.w, r.y, r.y + r.h]; if (s.at < lo - 1 || s.at > hi + 1) continue;
      list = list.flatMap(([p, q]) => b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(v => v[1] - v[0] > thick)); }
    for (const [p, q] of list) out.push({ ...s, a: p, b: q }); }
  return out;
}
export { unionRects, innerRect };
