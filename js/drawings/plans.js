// 평면도 A-201~ (층마다 1장) + 지붕 평면도. 벽·창호·기구 부품은 plan-parts.js.
import { LW, AREA, C, sheet, line, rect, poly, circle, text, loops, dimH, dimV, dimChain, grid, northArrow, scaleBar, sectionMark, viewTitle, pickScale, textW, openingTags, sectionCuts, axes, hatch } from './frame.js';
import { SYSTEMS, systemLayers, ROOM_TYPES, bboxOf, wallThickness } from '../core/model.js';
import { insetLoop } from './geom.js';
import { roofGeom } from './axon.js';
import { LIFT, liftShafts } from '../engine/lift.js';
import { bld, unitMarks, pilotiPlan, POST } from './units.js';
import { viewport, drawWalls, drawOpening, drawItem, drawStairs, drawLift, furnish, innerRect, tagPos, doorSwing, slideLeaf } from './plan-parts.js';

const PLAN_SCALES = [50, 60, 75, 100, 125, 150, 200, 300];
const M = { l: 31, r: 25, t: 31, b: 34 }; // 치수·축열·제목이 차지하는 종이 여백 mm
const T1 = 9.2, T2 = 14.8, T3 = 20.4;           // 치수선 3단: 창호 / 축열 / 전체
const n0 = v => Math.round(v).toLocaleString('en-US');

/** 도면을 가운데 놓고 시야를 만든다. b=집 좌표 범위(벽 바깥면 포함). door={N,S,W,E}=밖으로 여는 문 폭 mm → 그쪽 치수선을 문 궤적 밖으로 민다 */
function frameView(b, door = {}) {
  let n, k, off; for (n of PLAN_SCALES) { k = C(n); off = s => door[s] ? Math.max(0, door[s] * k + 2.5 - T1 + 3) : 0; if (b.w * k <= AREA.w - M.l - M.r - off('W') - off('E') && b.h * k <= AREA.h - M.t - M.b - off('N') - off('S')) break; }
  const w = b.w * k, h = b.h * k, l = M.l + off('W'), t = M.t + off('N');
  const x = AREA.x + l + (AREA.w - l - M.r - off('E') - w) / 2, y = AREA.y + t + (AREA.h - t - M.b - off('S') - h) / 2;
  // box=도면 바깥면. x·y·x2·y2는 치수선 기준선(문이 있으면 밖으로 밀림), wall=실제 벽면
  return { n, k, V: viewport(x - b.x * k, y - b.y * k, k), box: { x: x - off('W'), y: y - off('N'), x2: x + w + off('E'), y2: y + h + off('S'), w, h, cx: x + w / 2, wall: { x, y, x2: x + w, y2: y + h } } };
}

/** 축열 풍선 + 도면을 관통하는 옅은 일점쇄선 */
function drawAxes(ax, V, B, noBubbleLine) {
  const xs = ax.xs.map(a => ({ at: V.x(a.at), label: a.label })), ys = ax.ys.map(a => ({ at: V.y(a.at), label: a.label }));
  const thru = xs.map(a => line(a.at, B.y - T3, a.at, B.y2 + 1, { w: LW.hair, dash: 'center', color: '#8a8a8a' })).join('') + ys.map(a => line(B.x - T3, a.at, B.x2 + 1, a.at, { w: LW.hair, dash: 'center', color: '#8a8a8a' })).join('');
  return { thru, bubbles: noBubbleLine ? '' : grid(xs, { y1: B.y - T3 - 3, y2: B.y - T3 - 1, ys, x1: B.x - T3 - 3, x2: B.x - T3 - 1 }) };
}

/** 방향별로 밖으로 여는 문의 최대 폭 */
const outDoors = f => { const o = {}; f.walls.forEach(w => w.ext && w.openings.forEach(q => { if (q.kind === 'door' && /여닫이|현관|유리문/.test(q.style) && doorSwing(q, w, f).into === null && (w.at === f.bbox[w.dir === 'h' ? 'y' : 'x'] || w.at === (w.dir === 'h' ? f.bbox.y + f.bbox.h : f.bbox.x + f.bbox.w))) o[w.face] = Math.max(o[w.face] || 0, q.w); })); return o; };
/** 한 방향 외벽 개구부 끝점들(집 좌표) */
const openingStops = (f, face, lo, hi) => [lo, ...f.walls.filter(w => w.face === face).flatMap(w => w.openings.filter(o => o.kind !== 'open').flatMap(o => { const c = w.dir === 'h' ? o.x : o.y; return [c - o.w / 2, c + o.w / 2]; })), hi].map(v => Math.min(hi, Math.max(lo, v)));

function drawDims(f, ax, V, B) {
  const b = B.all || f.bbox, x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h, X = a => [...new Set(a)].map(V.x), Y = a => [...new Set(a)].map(V.y), o = { k: V.k, bg: true };
  const axX = [x0, ...ax.xs.map(a => a.at).filter(a => a > x0 && a < x1), x1], axY = [y0, ...ax.ys.map(a => a.at).filter(a => a > y0 && a < y1), y1], g = 0.5;
  const q = B.own, e = 3.2; // e=안쪽 치수 글자를 보조선이 가르지 않게 띄우는 거리
  return dimChain('h', X(openingStops(f, 'N', x0, x1)), B.y - T1, null, { ...o, from: q.y - g }) + dimChain('h', X(axX), B.y - T2, null, { ...o, from: B.y - T1 - e }) + dimH(V.x(x0), V.x(x1), B.y - T3, n0(b.w), { from: B.y - T2 - e, bg: true })
    + dimChain('h', X(openingStops(f, 'S', x0, x1)), B.y2 + T1, null, { ...o, from: q.y2 + g }) + dimChain('h', X(axX), B.y2 + T2, null, { ...o, from: B.y2 + T1 })
    + dimChain('v', Y(openingStops(f, 'W', y0, y1)), B.x - T1, null, { ...o, from: q.x - g }) + dimChain('v', Y(axY), B.x - T2, null, { ...o, from: B.x - T1 - e }) + dimV(V.y(y0), V.y(y1), B.x - T3, n0(b.h), { from: B.x - T2 - e, bg: true })
    + dimChain('v', Y(openingStops(f, 'E', y0, y1)), B.x2 + T1, null, { ...o, right: true, from: q.x2 + g }) + dimChain('v', Y(axY), B.x2 + T2, null, { ...o, right: true, from: B.x2 + T1 + e });
}

/** 단면선 끝 표시(치수선 바깥) */
export function drawCuts(cuts, V, B, bubbles = []) {
  let s = ''; const R = 2.6;
  const clear = (at, list) => { let off = 0; if (list.some(a => Math.abs(a - at) < 6.8)) off = 7; return off; };
  for (const c of Object.values(cuts)) {
    const o = { w: LW.main, dash: 'site' };
    if (c.axis === 'x') { const x = V.x(c.at), t = B.y - T3 - 6 - clear(x, bubbles.x || []), b = B.y2 + T2 + 6; s += line(x, t + R, x, B.wall.y + 3, o) + line(x, B.wall.y2 - 3, x, b - R, o) + sectionMark(x, t, c.label, c.look, { r: R }) + sectionMark(x, b, c.label + "'", c.look, { r: R }); }
    else { const y = V.y(c.at), l = B.x - T3 - 6 - clear(y, bubbles.y || []), r = B.x2 + T2 + 6.8; s += line(l + R, y, B.wall.x + 3, y, o) + line(B.wall.x2 - 3, y, r - R, y, o) + sectionMark(l, y, c.label, c.look, { r: R }) + sectionMark(r, y, c.label + "'", c.look, { r: R }); }
  }
  return s;
}

/** 실명·면적·안목치수. 기구와 문 궤적을 피해 자리를 찾는다 */
function roomLabel(r, q, V, busy, head) {
  const I = q.I, all = r.type === 'lift' ? [[r.name, 2.4, true]] : [...(head ? [[head, 3.9, true]] : []), [r.name, 3, true], [ROOM_TYPES[r.type]?.noArea ? '(아래층 뚫림)' : `${r.area.toFixed(2)}㎡`, 2.3], [`안목 ${n0(I.w)}×${n0(I.h)}`, 1.9]], box = V.box(I);
  const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), cx = box.x + box.w / 2, cy = box.y + box.h / 2; let best = null;
  for (const [cnt, f] of all.length < 3 ? [[1, 1], [1, .8]] : [...(head ? [[4, 1], [4, .88], [4, .75]] : []), [3, 1], [3, .88], [2, 1], [2, .85], [2, .7], [1, .8]]) { // 겹치면 줄 수·크기를 줄여 다시 찾는다
    const use = all.slice(0, cnt), w = Math.max(...use.map(a => textW(a[0], a[1]))) * f + 1, h = use.reduce((s, a) => s + a[1] * 1.45, 0) * f, rx = box.w - w - .6, ry = box.h - h - .6; if (rx < 0 || ry < 0) continue; let cur = null;
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) { const a = { x: box.x + .3 + rx * i / 20, y: box.y + .3 + ry * j / 20, w, h, use, f }; a.bad = busy.reduce((s, b) => s + over(a, b) * (b.weight || 1), 0); a.cost = a.bad * 30 + Math.hypot(a.x + w / 2 - cx, a.y + h / 2 - cy); if (!cur || a.cost < cur.cost) cur = a; }
    if (!best || cur.bad < best.bad * .5) best = cur; if (best.bad < .5) break;
  }
  if (!best) return text(cx, cy, r.name, { size: Math.max(1.6, Math.min(3, box.w / textW(r.name, 1))), mid: true, bold: true });
  let y = best.y, s = ''; for (const [t, z, bold] of best.use) { y += z * best.f * 1.45; s += text(best.x + best.w / 2, y - z * best.f * 0.4, t, { size: z * best.f, bold, bg: true }); if (t === head) { const w = textW(t, z * best.f) / 2 + 1.2; s += rect(best.x + best.w / 2 - w, y - z * best.f * 1.32, w * 2, z * best.f * 1.25, { w: LW.main }); } }
  return s;
}

function planSheet(p, d, f, no, tags, cuts, ax) {
  const sys = p.house.system, top = f.index === d.floors.length - 1, tE = Math.max(0, ...f.walls.filter(w => w.ext).map(w => w.thick)) / 2, b = f.bbox, U = bld(p, d), u = f.index || U.piloti.area > 1 ? bboxOf(d.footprint) : b, { n, k, V, box: B } = frameView({ x: u.x - tE, y: u.y - tE, w: u.w + 2 * tE, h: u.h + 2 * tE }, outDoors(f));
  if (U.piloti.area > 1 && !f.index) B.all = u; // 필로티 층 치수는 위층 외곽까지
  B.own = { x: V.x(b.x - tE), y: V.y(b.y - tE), x2: V.x(b.x + b.w + tE), y2: V.y(b.y + b.h + tE) }; // 이 층 벽면(위층이 작을 때 치수선은 집 전체 바깥에 둔다)
  const lower = f.index > 0 ? d.roofs.filter(r => r.level === f.index - 1) : []; let floorS = '', fixS = '', opS = '', labelS = '', stairInfo = null, shaft = null; const labels = [];
  const A = drawAxes(ax, V, B), heads = new Map(); // 호수는 그 집에서 이 층의 가장 큰 방에 쓴다
  if (U.on) for (const g of U.units) { const rs = g.rooms.filter(r => r.f.index === f.index && !['stairs', 'lift', 'void'].includes(r.type)).sort((a, b) => b.w * b.h - a.w * a.h); if (rs.length && g.kind !== 'common') heads.set(rs[0].id, g.name); }
  for (const r of f.rooms) {
    const I = V.box(innerRect(r, f)), t = ROOM_TYPES[r.type] || {};
    if (t.wet || r.type === 'entry' || r.type === 'core') floorS += hatch(I, 'tile', { gap: 300 * k, color: '#d3d3d0' });
    if (r.type === 'void') floorS += line(I.x, I.y, I.x + I.w, I.y + I.h, { w: LW.hair, dash: 'dash' }) + line(I.x + I.w, I.y, I.x, I.y + I.h, { w: LW.hair, dash: 'dash' });
    const q = furnish(r, f, p), busy = [];
    if (r.type === 'stairs') { const dn = f.index > 0, st = drawStairs(r, f, V, { down: dn, height: (dn ? d.floors[f.index - 1] : f).height }); fixS += st.svg; stairInfo ||= st.spec; }
    if (r.type === 'lift') { fixS += drawLift(r, f, V); shaft = liftShafts(d).find(s => s.stops.some(v => v.r.id === r.id)); }
    q.items.forEach(it => { fixS += drawItem(it, V); busy.push({ ...V.box(it.box), weight: it.kind === 'table' ? 3 : 2 }); });
    q.block.forEach(a => busy.push({ ...V.box(a), weight: a.swing ? 0.8 : 0.15 }));
    labels.push([r, q, busy]);
  }
  for (const w of f.walls) for (const o of w.openings) { opS += drawOpening(o, w, f, V, tags.byId[o.id]); const lf = slideLeaf(o, w, f); if (lf) labels.forEach(l => l[2].push({ ...V.box(lf), weight: 3 })); if (tags.byId[o.id]) { const t = tagPos(o, w, f, V); labels.forEach(l => l[2].push({ x: t[0] - 2.3, y: t[1] - 2.3, w: 4.6, h: 4.6, weight: 4 })); } }
  for (const [r, q, busy] of labels) labelS += roomLabel(r, q, V, busy, heads.get(r.id));
  let below = ''; for (const r of lower) below += loops(r.loops.map(l => l.map(q => [V.x(q[0]), V.y(q[1])])), { w: LW.thin }) + (() => { const g = V.box(r.rects.reduce((m, a) => a.w * a.h > m.w * m.h ? a : m)); return text(g.x + g.w / 2, g.y + g.h / 2, `${d.floors[r.level].name} 지붕(평지붕)`, { size: 2.6, mid: true, fill: '#444' }); })();
  const cx = B.cx, ty = AREA.y + AREA.h - 9, scale = '1:' + n;
  if (U.on && f.index === 0) below += pilotiPlan(p, d, V);
  const body = below + A.thru + floorS + fixS + drawWalls(f, sys, V, p.site.climate) + opS + unitMarks(p, d, f, V) + labelS + drawCuts(cuts, V, B, { x: ax.xs.map(a => V.x(a.at)), y: ax.ys.map(a => V.y(a.at)) }) + A.bubbles + drawDims(f, ax, V, B)
    + viewTitle(cx, ty, `${f.name} 평면도`, scale) + northArrow(AREA.x + AREA.w - 12, ty - 2, 5, p.site.north) + scaleBar(AREA.x + 4, ty + 2, k);
  const L = a => a.map(l => l[0].includes(String(l[1])) ? l[0] : `${l[0]} ${l[1]}`).join(' + '), wet = f.rooms.filter(r => ROOM_TYPES[r.type]?.wet).map(r => r.name);
  const more = !U.on ? [] : [`네모 안 글자는 호수. 빨간 일점쇄선은 세대 경계벽: 내화구조로 윗층 바닥 밑까지 막고 소리를 막는 구조로 한다(D-111).`, f.walls.some(w => !w.ext && w.openings.some(o => o.style === '현관문')) ? '방화문 표기한 집 현관문은 60분 이상 방화문+자동 닫힘 장치로 계획. 등급은 건축사·소방 확인.' : '', f.index === 0 && U.posts.length ? `필로티: 기둥 ${POST}×${POST} ${U.posts.length}개(대표 크기), 주차 ${U.stalls.length}칸. 차가 곧장 밖으로 나가는 길을 비운다. 기둥 크기와 철근은 구조계산으로 정한다.` : ''];
  const notes = ['치수는 mm. 벽 중심선 기준이고, 방 안 "안목"은 마감 뒤 실제 안쪽 크기.', `외벽 ${wallThickness(sys, true, p.site.climate)}mm(바깥→안): ${L(systemLayers(sys, p.site.climate))}.`, `내벽 ${wallThickness(sys, false)}mm: ${L(SYSTEMS[sys].int)}.`,
    `층고 ${n0(f.height)}, 천장고 ${n0(f.ceiling)}. 바닥 면적 ${f.area.toFixed(2)}㎡.`, 'W=창, D=문. 번호별 크기·유리 사양은 창호도 참조.', wet.length ? `${[...new Set(wet)].join('·')}: 바닥·벽 방수 후 타일. 배수구 쪽으로 물매를 준다.` : '',
    f.index === 0 ? `1층 바닥은 지반보다 ${n0(p.house.foundation.height)}mm 높다. 현관 앞 디딤단은 현장 지반에 맞춰 별도 설계.` : '발코니·창 추락 방지 난간은 상세도와 건축사 확인에 따른다.', stairInfo ? `계단: ${stairInfo.n}단, 단높이 약 ${Math.round(stairInfo.rise)}, 단너비 약 ${Math.round(stairInfo.tread)}${stairInfo.tread < 230 ? ' (너무 좁음. 계단 칸을 키울 것)' : ''}.` : '',
    shaft ? `엘리베이터: ${LIFT.people}인승 ${LIFT.kg}kg 기준. 승강로 안쪽 ${n0(shaft.I.w)}×${n0(shaft.I.h)}${f.index === 0 ? `, 1층 바닥 아래 피트 ${n0(LIFT.pit)}` : ''}${top ? `, 이 층 바닥에서 꼭대기 천장까지 ${n0(LIFT.over)}` : ''}. 업체 승강로 도면으로 확정한 뒤 시공.` : '',
    ...more, '위생기구·주방가구 위치는 자동 배치안. 배관 시공 전에 제품 치수로 확정. 회색 가구는 크기 가늠용.', '구조 부재와 내력벽은 구조도 참조. 벽을 옮기거나 뚫기 전에 건축사·구조기술사 확인.', top ? '' : '위층 벽 위치는 다음 층 평면도와 겹쳐 확인.'].filter(Boolean);
  return sheet({ id: 'plan-' + f.id, no, title: `${f.name} 평면도`, scale, project: p, body, notes });
}

/* ---------- 지붕 평면도 ---------- */
const clipSeg = (a, b, rects) => { // 선분을 직사각형들 안쪽 조각으로 자른다
  const N = 400, out = []; let st = null; const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], inn = q => rects.some(r => q[0] >= r.x - 1 && q[0] <= r.x + r.w + 1 && q[1] >= r.y - 1 && q[1] <= r.y + r.h + 1);
  for (let i = 0; i <= N; i++) { const q = at(i / N), v = inn(q); if (v && !st) st = q; if (st && (!v || i === N)) { const e = v ? q : at((i - 1) / N); if (Math.hypot(e[0] - st[0], e[1] - st[1]) > 50) out.push([st, e]); st = null; } } return out;
};
/** 용마루·추녀(모서리 능선)·골짜기 선분 [{kind:'ridge'|'hip'|'valley', a, b}] 집 좌표 */
export function roofLines(r, ro) {
  if (r.wings?.length > 1) return roofGeom(r).lines;
  const b = r.bbox, c = bboxOf(r.cover), out = [], add = (kind, p, q) => clipSeg(p, q, r.cover).forEach(([a, z]) => out.push({ kind, a, b: z }));
  if (r.type === '박공') { if (ro.ridge === 'x') add('ridge', [c.x, b.y + b.h / 2], [c.x + c.w, b.y + b.h / 2]); else add('ridge', [b.x + b.w / 2, c.y], [b.x + b.w / 2, c.y + c.h]); }
  if (r.type === '모임') { const m = Math.min(c.w, c.h) / 2, hz = c.w >= c.h, p = hz ? [c.x + m, c.y + m] : [c.x + m, c.y + m], q = hz ? [c.x + c.w - m, c.y + m] : [c.x + m, c.y + c.h - m]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 50) add('ridge', p, q);
    add('hip', [c.x, c.y], p); add('hip', [c.x + c.w, c.y], hz ? q : p); add('hip', [c.x, c.y + c.h], hz ? p : q); add('hip', [c.x + c.w, c.y + c.h], q); }
  return out;
}
/** 날개 지붕: 한 변에 처마와 박공이 섞이므로 꺾이는 점에서 끊어 처마만 이어 붙인다 */
function wingEaves(r) {
  const pts = roofGeom(r).facets.flatMap(f => f.poly), out = [];
  for (const lp of r.loops) lp.forEach((a, i) => { const b = lp[(i + 1) % lp.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [t[1], -t[0]], ss = [...new Set([0, L, ...pts.filter(p => Math.abs((p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]) < 1).map(p => Math.round((p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1])).filter(s => s > 1 && s < L - 1)])].sort((p, q) => p - q), at = s => [a[0] + t[0] * s, a[1] + t[1] * s]; let last = null;
    for (let j = 1; j < ss.length; j++) { const u = ss[j - 1], v = ss[j], m = at((u + v) / 2), eave = r.zAt(m[0] + n[0] * 100, m[1] + n[1] * 100) < r.zAt(m[0] - n[0] * 10, m[1] - n[1] * 10) - 1 && Math.abs(r.zAt(...at(u + 1)) - r.zAt(...at(v - 1))) < 1; if (!eave) { last = null; continue; } if (last) { last.b = at(v); last.len += v - u; } else out.push(last = { a: at(u), b: at(v), out: n, len: v - u, eave: true }); } });
  return out;
}
/** 물이 떨어지는 처마 변. [{a,b,out:[nx,ny]}] */
export function eaveEdges(r) {
  if (r.type === '평지붕') return [];
  if (r.wings?.length > 1) return wingEaves(r);
  return r.loops.flatMap(lp => lp.map((a, i) => { const b = lp[(i + 1) % lp.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return { a, b, out: n, len: L, eave: r.zAt(m[0] + n[0] * 100, m[1] + n[1] * 100) < r.zAt(m[0] - n[0] * 100, m[1] - n[1] * 100) - 1 }; })).filter(e => e.eave);
}
/** 선홈통 위치: 처마 변마다 양 끝, 12m 넘으면 가운데 추가. 집 좌표 [x,y] */
export function downspouts(r) {
  const out = []; for (const e of eaveEdges(r)) { const n = Math.max(2, Math.ceil(e.len / 12000) + 1), d = [(e.b[0] - e.a[0]) / e.len, (e.b[1] - e.a[1]) / e.len], pad = Math.min(400, e.len / 4); if (e.len < 1200) continue; for (let i = 0; i < n; i++) { const u = pad + (e.len - 2 * pad) * i / (n - 1), q = [e.a[0] + d[0] * u, e.a[1] + d[1] * u]; if (!out.some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1200)) out.push(q); } } return out;
}
const arrow = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), h = q => [x2 - 2.6 * Math.cos(a + q), y2 - 2.6 * Math.sin(a + q)]; return line(x1, y1, x2, y2, { w: LW.thin }) + poly([[x2, y2], h(.32), h(-.32)], { fill: '#000', w: LW.hair }); };

function roofSheet(p, d, no, cuts, ax) {
  const ro = p.house.roof, G = 120, all = d.roofs.flatMap(r => r.cover), b0 = bboxOf(all), { n, k, V, box: B } = frameView({ x: b0.x - G, y: b0.y - G, w: b0.w + 2 * G, h: b0.h + 2 * G }), P = q => [V.x(q[0]), V.y(q[1])], Q = ls => ls.map(l => l.map(P));
  let s = '', lab = ''; const A = drawAxes(ax, V, B), towers = liftShafts(d).filter(q => q.out); let spouts = 0;
  for (const r of [...d.roofs].sort((a, b) => a.level - b.level)) {
    const f = d.floors[r.level], isMain = r === d.mainRoof; s += loops(Q(r.loops), { fill: '#fff', w: LW.main });
    if (r.type === '평지붕') { const tE = f.walls.find(w => w.ext).thick / 2; // 난간벽 바깥면 = 외벽 바깥면
      s += loops(Q(r.loops.map(l => insetLoop(l, -tE))), { fill: '#fff', w: LW.main }) + loops(Q(r.loops.map(l => insetLoop(l, 200 - tE))), { w: LW.thin });
      for (const g of r.rects.filter(a => a.w * a.h > 3e6)) { const x = V.x(g.x), y = V.y(g.y), w = g.w * k, h = g.h * k, hz = w >= h, dr = hz ? [[x + 6, y + h / 2], [x + w - 6, y + h / 2]] : [[x + w / 2, y + 6], [x + w / 2, y + h - 6]], mid = [x + w / 2, y + h / 2], big = Math.min(w, h) > 20;
        dr.forEach(q => { spouts++; s += circle(q[0], q[1], 1.3, { w: LW.thin, fill: '#fff' }) + line(q[0] - 1.3, q[1], q[0] + 1.3, q[1], { w: LW.hair }) + line(q[0], q[1] - 1.3, q[0], q[1] + 1.3, { w: LW.hair }); const v = [mid[0] - q[0], mid[1] - q[1]], L = Math.hypot(...v), g0 = hz ? 20 : 9; if (L > g0 + 6) lab += arrow(mid[0] - v[0] / L * g0, mid[1] - v[1] / L * g0, q[0] + v[0] / L * 2.5, q[1] + v[1] / L * 2.5); });
        (big ? [isMain ? '평지붕' : `${f.name} 지붕(평지붕)`, '물매 1/50 이상(권장)', `난간벽 H ${n0(r.parapet)}`] : ['평지붕']).forEach((t, i) => lab += text(mid[0], mid[1] - 3 + i * 3.8, t, { size: i ? 2.2 : big ? 3 : 2.2, bold: !i, mid: true, bg: true })); }
      continue; }
    // 지붕 골(강판 이음 방향) 옅게
    s += (r.type === '모임' || r.wings?.length > 1 ? '' : roofSeams(r, ro, V)) + loops(Q(f.loops.map(l => insetLoop(l, -f.walls.find(w => w.ext).thick / 2))), { w: LW.thin, dash: 'hidden' });
    for (const l of roofLines(r, ro)) { const a = P(l.a), z = P(l.b); if (l.kind === 'ridge') { const hz = Math.abs(a[1] - z[1]) < .01, o = 0.7; s += hz ? line(a[0], a[1] - o, z[0], z[1] - o, { w: LW.thin }) + line(a[0], a[1] + o, z[0], z[1] + o, { w: LW.thin }) : line(a[0] - o, a[1], z[0] - o, z[1], { w: LW.thin }) + line(a[0] + o, a[1], z[0] + o, z[1], { w: LW.thin }); const L = Math.hypot(a[0] - z[0], a[1] - z[1]); if (L > 18) lab += hz ? text(a[0] + L * .2, a[1] - 2, '용마루', { size: 2.4, bg: true }) : text(Math.min(a[0], z[0]) - 2, Math.min(a[1], z[1]) + L * .2, '용마루', { size: 2.4, rot: -90, bg: true }); } else { s += line(...a, ...z, { w: LW.main, ...(l.kind === 'valley' ? { dash: 'center' } : {}) }); const L = Math.hypot(a[0] - z[0], a[1] - z[1]); if (l.kind === 'valley' && L > 14) lab += text((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, '골짜기', { size: 2.2, mid: true, bg: true }); } }
    const es = eaveEdges(r); for (const e of es) { const a = P(e.a), z = P(e.b), g = G * k, o = e.out; s += poly([a, z, [z[0] + o[0] * g, z[1] + o[1] * g], [a[0] + o[0] * g, a[1] + o[1] * g]], { w: LW.thin, fill: '#fff' }); }
    for (const q of downspouts(r)) { const e = es.find(e => Math.abs((q[0] - e.a[0]) * e.out[0] + (q[1] - e.a[1]) * e.out[1]) < 1), c = P(q), g = G * k / 2; spouts++; s += circle(c[0] + e.out[0] * g, c[1] + e.out[1] * g, 0.95, { fill: '#000', w: LW.thin }); }
    // 경사면마다 물매 화살표: 긴 처마에서 안쪽으로 올라간 지점 → 처마
    const deg = Math.atan(r.pitch) * 180 / Math.PI, label = `물매 ${(r.pitch * 10).toFixed(1).replace('.0', '')}/10 (${deg.toFixed(1)}°)`;
    for (const e of es) { if (e.len * k < 18) continue; const m = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]; let depth = 0; while (depth < 30000 && inCover(r, m[0] - e.out[0] * (depth + 100), m[1] - e.out[1] * (depth + 100)) && r.zAt(m[0] - e.out[0] * (depth + 100), m[1] - e.out[1] * (depth + 100)) > r.zAt(m[0] - e.out[0] * depth, m[1] - e.out[1] * depth)) depth += 100;
      if (depth * k < 14 || towers.some(q => { const x = m[0] - e.out[0] * depth / 2, y = m[1] - e.out[1] * depth / 2; return x > q.x - 600 && x < q.x + q.w + 600 && y > q.y - 300 && y < q.y + q.h + 300; })) continue; const c = P(m), z = P([m[0] - e.out[0] * depth, m[1] - e.out[1] * depth]), q = t => [c[0] + (z[0] - c[0]) * t, c[1] + (z[1] - c[1]) * t], a1 = q(.72), a2 = q(.3), hz = Math.abs(e.out[0]) > .5; lab += arrow(...a1, ...a2) + text((a1[0] + a2[0]) / 2 + (hz ? 0 : 2), (a1[1] + a2[1]) / 2 + (hz ? -2 : 0), label, { size: 2.4, anchor: hz ? 'middle' : 'start', mid: !hz, bg: true }); }
    if (isMain) for (const e of es.slice(0, 1)) { const c = P([e.a[0] + (e.b[0] - e.a[0]) * .3, e.a[1] + (e.b[1] - e.a[1]) * .3]), u = e.out; lab += text(c[0] - u[0] * 4, c[1] - u[1] * 4, '처마홈통(점은 선홈통)', { size: 2.2, mid: true, bg: true, rot: Math.abs(u[0]) > .5 ? -90 : 0 }); }
  }
  // 치수: 벽 중심선 + 내민 길이 + 전체
  const same = (a, b) => Math.abs(a - b) < 1, w0 = bboxOf(d.footprint), c0 = b0, h1 = [c0.x, w0.x, w0.x + w0.w, c0.x + c0.w], v1 = [c0.y, w0.y, w0.y + w0.h, c0.y + c0.h], o = { k, bg: true }, ch = (a, f) => [...new Set(a)].map(f), inX = ax.xs.map(a => a.at), inY = ax.ys.map(a => a.at);
  const dims = dimChain('h', ch([c0.x, ...inX, c0.x + c0.w], V.x), B.y - T1, null, { ...o, from: B.y }) + (same(c0.x, w0.x) && same(c0.w, w0.w) ? '' : dimChain('h', ch(h1, V.x), B.y - T2, null, { ...o, from: B.y - T1 })) + dimH(V.x(c0.x), V.x(c0.x + c0.w), B.y - T3, n0(c0.w), { from: B.y - T2, bg: true })
    + dimChain('v', ch([c0.y, ...inY, c0.y + c0.h], V.y), B.x - T1, null, { ...o, from: B.x }) + (same(c0.y, w0.y) && same(c0.h, w0.h) ? '' : dimChain('v', ch(v1, V.y), B.x - T2, null, { ...o, from: B.x - T1 })) + dimV(V.y(c0.y), V.y(c0.y + c0.h), B.x - T3, n0(c0.h), { from: B.x - T2, bg: true });
  const cx = B.cx, ty = AREA.y + AREA.h - 9, scale = '1:' + n, mr = d.mainRoof, flat = !mr || mr.type === '평지붕';
  const body = s + A.thru + lab + towers.map(q => rect(V.x(q.x) - 1.5, V.y(q.y) - 1.5, q.w * k + 3, q.h * k + 3, { w: LW.main, fill: '#fff' }) + text(V.x(q.x + q.w / 2), V.y(q.y + q.h / 2) - 2, '승강로', { size: 2.4, mid: true, bold: true }) + text(V.x(q.x + q.w / 2), V.y(q.y + q.h / 2) + 2, `지붕 위 ${n0(q.out)}`, { size: 2, mid: true })).join('') + drawCuts(cuts, V, B, { x: ax.xs.map(a => V.x(a.at)), y: ax.ys.map(a => V.y(a.at)) }) + A.bubbles + dims + viewTitle(cx, ty, '지붕 평면도', scale) + northArrow(AREA.x + AREA.w - 12, ty - 2, 5, p.site.north) + scaleBar(AREA.x + 4, ty + 2, k);
  const notes = ['치수는 mm.' + (flat ? '' : ' 점선은 아래 외벽 바깥면.'), `지붕 형식 ${mr?.type || '-'}. 마감 ${flat ? '방수 + 보호층(평지붕)' : p.house.finishes.roof}.`, flat ? '' : `물매 ${(mr.pitch * 10).toFixed(1)}/10. 수평 1m에 ${n0(mr.pitch * 1000)}mm 올라간다.`, flat ? '' : `처마·박공 내밀기 ${n0(mr.overhang)}mm(벽 중심선 기준).${mr.overhang >= 1000 ? ' 벽 중심선에서 1m 이상 나간 부분은 건축면적에 들어갈 수 있으니 건축사 확인.' : ''}`,
    `지붕 면적(경사 반영) ${d.q.roofArea.toFixed(1)}㎡, 수평 투영 ${d.roofs.reduce((a, r) => a + r.planArea, 0).toFixed(1)}㎡.`, `선홈통·배수구 ${spouts}곳은 자동 배치안. 관경은 지역 강우량과 지붕 면적으로 계산해 확정.`, flat ? '배수구가 막힐 때를 대비해 난간벽에 넘침구(오버플로)를 둔다.' : (mr.type === '외쪽' ? '지붕 위쪽 끝' : '용마루') + ' 환기구와 처마 환기구를 이어 지붕 속 습기를 뺀다. 단면 상세 참조.', '빗물은 우수관으로 뺀다. 오수관·정화조에 연결 금지.', '벽과 지붕이 만나는 곳, 굴뚝·환기관 둘레는 비흘림(후레싱) 필수. 상세도 참조.', mr?.wings?.length > 1 ? `날개 ${mr.wings.length}개 지붕. 일점쇄선=골짜기(두 지붕이 만나 물이 모이는 선). 골짜기 강판과 방수 시트를 두 겹으로 깔고, 골짜기 서까래는 구조계산으로 정한다.` : mr?.loops.some(l => l.length > 4) && !flat ? '들고 난 벽까지 큰 지붕 하나로 덮는다. 들어간 벽은 지붕 밑까지 더 높아지니 골조 도면에서 확인.' : ''].filter(Boolean);
  return sheet({ id: 'plan-roof', no, title: '지붕 평면도', scale, project: p, body, notes });
}
const inCover = (r, x, y) => r.cover.some(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
function roofSeams(r, ro, V) {
  const vert = r.type === '박공' ? ro.ridge === 'x' : 'NS'.includes(ro.low || 'S'); let s = '';
  for (const c of r.cover) { const L = vert ? c.w : c.h, step = 900; for (let u = step; u < L; u += step) s += vert ? line(V.x(c.x + u), V.y(c.y), V.x(c.x + u), V.y(c.y + c.h), { w: 0.07, color: '#bbb' }) : line(V.x(c.x), V.y(c.y + u), V.x(c.x + c.w), V.y(c.y + u), { w: 0.07, color: '#bbb' }); } return s;
}

export function sheets(p, d) {
  if (!d.floors.length) return [];
  const tags = openingTags(d), cuts = sectionCuts(d), ax = axes(d), fs = d.floors.filter(f => f.rooms.length), out = fs.map((f, i) => planSheet(p, d, f, `A-${201 + i}`, tags, cuts, ax));
  if (d.roofs.length) out.push(roofSheet(p, d, `A-${201 + fs.length}`, cuts, ax));
  return out;
}
