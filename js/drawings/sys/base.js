// 구조도·설비도 공용: 종이 배치, 옅은 바탕 평면, 벽면 자리 찾기, 글자 겹침 피하기. DOM 없음.
import { LW, AREA, C, line, rect, poly, path, text, textW, pickScale, dimChain, scaleBar, northArrow } from '../frame.js';

export const GRAY = '#b9b9b4', INK = '#222';
const n1 = v => Math.round(v * 100) / 100;
export const nf = v => Math.round(v).toLocaleString('en-US');

/** 실제 mm 상자 bb를 종이 상자 box 안에 넣는다 → {den,k,scale,X,Y,L} */
export function fit(bb, box, list = [50, 60, 80, 100, 150, 200, 300]) {
  const den = pickScale(bb.w, bb.h, box.w, box.h, list), k = C(den);
  const ox = box.x + (box.w - bb.w * k) / 2 - bb.x * k, oy = box.y + (box.h - bb.h * k) / 2 - bb.y * k;
  return { den, k, scale: '1:' + den, X: v => ox + v * k, Y: v => oy + v * k, L: v => v * k, P: p => [ox + p[0] * k, oy + p[1] * k] };
}
export const PLAN_BOX = { x: AREA.x + 20, y: AREA.y + 17, w: AREA.w - 36, h: 174 };

/* ---------- 방·벽·문 ---------- */
/** 방 안쪽 면(벽 두께를 뺀 직사각형) */
export function inner(floor, room) {
  const half = side => { // N S W E
    const h = side === 'N' || side === 'S', at = { N: room.y, S: room.y + room.h, W: room.x, E: room.x + room.w }[side], a = h ? room.x : room.y, b = h ? room.x + room.w : room.y + room.h;
    return Math.max(0, ...floor.walls.filter(w => (w.dir === 'h') === h && Math.abs(w.at - at) < 1 && Math.min(w.b, b) - Math.max(w.a, a) > 1).map(w => w.thick / 2)); };
  const N = half('N'), S = half('S'), W = half('W'), E = half('E');
  return { x: room.x + W, y: room.y + N, w: Math.max(100, room.w - W - E), h: Math.max(100, room.h - N - S) };
}
export const roomOf = (floor, id) => floor.rooms.find(r => r.id === id) || null;
/** 방에 닿은 개구부 [{o, w, c:중심 좌표[x,y], side:'N|S|E|W', other:반대쪽 방|null}] */
export const openingsOf = (floor, room) => floor.walls.filter(w => w.rooms.includes(room.id)).flatMap(w => w.openings.map(o => ({
  o, w, c: w.dir === 'h' ? [o.x, w.at] : [w.at, o.y], side: w.dir === 'h' ? (w.rooms[1] === room.id ? 'N' : 'S') : (w.rooms[1] === room.id ? 'W' : 'E'), other: roomOf(floor, w.rooms[0] === room.id ? w.rooms[1] : w.rooms[0]) })));
const PUBLIC = { entry: 5, hall: 5, living: 4, stairs: 3, kitchen: 2 };
/** 방의 주 출입구: 복도·거실 쪽으로 난 문을 우선 */
export function mainDoor(floor, room) {
  const ds = openingsOf(floor, room).filter(x => x.o.kind !== 'window');
  const v = x => (x.other ? (PUBLIC[x.other.type] || 1) * 10 : room.type === 'entry' ? 100 : -5) + (x.o.kind === 'door' ? 3 : 0);
  return ds.sort((a, b) => v(b) - v(a))[0] || null;
}
/** 문이 열리는 쪽 방 id. 복도·거실 반대쪽(사적인 방)으로 연다. flip 짝수=경첩이 a쪽 */
export function swing(floor, w, o) {
  const [A, B] = w.rooms.map(id => roomOf(floor, id)), p = r => r ? (PUBLIC[r.type] || 0) : 9;
  const into = w.ext ? (A ? 1 : 0) : p(A) <= p(B) ? 0 : 1; // 0=북/서쪽 방. 밖으로 난 문은 바깥으로
  return { into: (o.flip & 2) ? 1 - into : into, hingeA: !(o.flip & 1), hinged: /여닫이|현관/.test(o.style || '') };
}
/** 손잡이 쪽 문 가장자리 좌표 */
export const latchPoint = (floor, x) => { const s = swing(floor, x.w, x.o).hingeA ? 1 : -1, d = s * (x.o.w / 2 + 180); return x.w.dir === 'h' ? [x.c[0] + d, x.c[1]] : [x.c[0], x.c[1] + d]; };

/** 벽면 자리 찾기. room 안쪽 둘레 100mm 간격 후보 중 target에 가장 가까운 빈 자리 */
export function wallSpot(floor, room, target, taken, { gap = 260, win = 'any', clear = 110, corner = 130, sides } = {}) {
  const b = inner(floor, room), ops = openingsOf(floor, room).filter(x => x.o.kind !== 'window' || win === 'none' || (win === 'low' && x.o.sill < 450)), list = [];
  const run = (side, n, a0, a1, f) => { if (sides && !sides.includes(side)) return; for (let a = a0 + corner; a <= a1 - corner; a += 50) { const [x, y] = f(a);
    if (ops.some(q => q.side === side && Math.abs((side === 'N' || side === 'S' ? q.c[0] : q.c[1]) - a) < q.o.w / 2 + clear)) continue;
    if (taken.some(t => Math.hypot(t.x - x, t.y - y) < gap)) continue; list.push({ x, y, side, n, d: Math.abs(x - target[0]) + Math.abs(y - target[1]) }); } };
  run('N', [0, 1], b.x, b.x + b.w, a => [a, b.y]); run('S', [0, -1], b.x, b.x + b.w, a => [a, b.y + b.h]);
  run('W', [1, 0], b.y, b.y + b.h, a => [b.x, a]); run('E', [-1, 0], b.y, b.y + b.h, a => [b.x + b.w, a]);
  const s = list.sort((p, q) => p.d - q.d)[0] || (gap > 120 ? null : { x: b.x + b.w / 2, y: b.y, side: 'N', n: [0, 1], d: 0 });
  if (!s) return wallSpot(floor, room, target, taken, { gap: 100, win, clear: 40, corner: 60 });
  s.room = room; taken.push(s); return s;
}

/* ---------- 바탕 평면 ---------- */
/** 옅은 회색 바탕 평면(벽·문·창). opt.fill 로 벽 색 변경, solid(w)=>색 으로 벽마다 지정 */
export function underlay(floor, t, opt = {}) {
  let s = ''; const g = { w: LW.hair, color: opt.line || '#8a8a86' };
  const box = (w, a, b) => w.dir === 'h' ? [t.X(a), t.Y(w.at - w.thick / 2), t.L(b - a), t.L(w.thick)] : [t.X(w.at - w.thick / 2), t.Y(a), t.L(w.thick), t.L(b - a)];
  for (const w of floor.walls) s += rect(...box(w, w.a - w.thick / 2, w.b + w.thick / 2), { fill: opt.solid?.(w) || opt.fill || '#d8d8d4', stroke: 'none' });
  for (const w of floor.walls) for (const o of w.openings) {
    const a = w.a + o.off, b = a + o.w, q = box(w, a, b), hz = w.dir === 'h'; s += rect(...q, { fill: '#fff', stroke: 'none' });
    const cap = v => hz ? line(t.X(v), q[1], t.X(v), q[1] + q[3], g) : line(q[0], t.Y(v), q[0] + q[2], t.Y(v), g); s += cap(a) + cap(b);
    if (o.kind === 'window') s += (hz ? [0, .4, .6, 1].map(f => line(q[0], q[1] + q[3] * f, q[0] + q[2], q[1] + q[3] * f, g)) : [0, .4, .6, 1].map(f => line(q[0] + q[2] * f, q[1], q[0] + q[2] * f, q[1] + q[3], g))).join('');
    if (o.kind === 'door' && !opt.noSwing) { const z = swing(floor, w, o), sg = z.into ? 1 : -1;
      if (z.hinged && !(w.ext && opt.flatExt)) { const h = z.hingeA ? a : b, e = z.hingeA ? b : a, f = w.at + sg * w.thick / 2, T = f + sg * o.w, sw = (sg > 0) === (z.hingeA === hz) ? 0 : 1, R = n1(t.L(o.w));
        const P = (u, v) => hz ? [t.X(u), t.Y(v)] : [t.X(v), t.Y(u)], [p1, p2, p3] = [P(h, f), P(h, T), P(e, f)];
        s += line(...p1, ...p2, g) + path(`M${p2.map(n1)}A${R} ${R} 0 0 ${sw} ${p3.map(n1)}`, g);
      } else s += hz ? line(t.X(a), t.Y(w.at), t.X(b), t.Y(w.at), { ...g, w: LW.main }) : line(t.X(w.at), t.Y(a), t.X(w.at), t.Y(b), { ...g, w: LW.main }); }
  }
  return s;
}
/** 외곽 치수(위쪽·왼쪽): 외벽 중심선에 닿는 칸막이 위치 */
export function outerDims(floor, t) {
  const b = floor.bbox, xs = [...new Set(floor.walls.filter(w => w.dir === 'v').map(w => w.at))], ys = [...new Set(floor.walls.filter(w => w.dir === 'h').map(w => w.at))];
  const y0 = t.Y(b.y) - 10, x0 = t.X(b.x) - 10;
  return dimChain('h', xs.map(t.X), y0, null, { k: t.k, from: t.Y(b.y) - 7 }) + dimChain('h', [t.X(b.x), t.X(b.x + b.w)], y0 - 6, null, { k: t.k }) +
    dimChain('v', ys.map(t.Y), x0, null, { k: t.k, from: t.X(b.x) - 7 }) + dimChain('v', [t.Y(b.y), t.Y(b.y + b.h)], x0 - 6, null, { k: t.k });
}
export const corner = (t, project, x = AREA.x + AREA.w - 12, y = AREA.y + AREA.h - 8) => scaleBar(x - 8 - 4 * ([500, 1000, 2000, 5000, 10000].find(v => v * t.k >= 9) || 10000) * t.k, y + 4, t.k) + northArrow(x + 2, y - 2, 4.5, project.site.north || 0);

/* ---------- 글자 겹침 피하기 ---------- */
export class Labels {
  constructor(bounds = AREA) { this.b = []; this.q = []; this.bounds = bounds; }
  /** 피해야 할 네모(종이 mm) */
  block(x0, y0, x1, y1) { this.b.push([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]); }
  dot(x, y, r = 1.8) { this.block(x - r, y - r, x + r, y + r); }
  /** 선분은 잘게 나눠 막는다 */
  seg(p, q, r = 0.4) { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3)); for (let i = 0; i < n; i++) { const a = [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n], b = [p[0] + (q[0] - p[0]) * (i + 1) / n, p[1] + (q[1] - p[1]) * (i + 1) / n]; this.block(Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r); } }
  add(x, y, str, o = {}) { this.q.push({ x, y, rows: Array.isArray(str) ? str : [str], o }); }
  /** 모은 글자를 빈 자리에 배치해 그린다 */
  draw() {
    let out = ''; const anchors = this.q.filter(q => !q.o.center).map(q => [q.x, q.y]), over = c => this.b.reduce((s, b) => s + Math.max(0, Math.min(c[2], b[2]) - Math.max(c[0], b[0])) * Math.max(0, Math.min(c[3], b[3]) - Math.max(c[1], b[1])), 0);
    for (const { x, y, rows, o } of this.q.sort((a, b) => (b.o.pri || 0) - (a.o.pri || 0))) {
      const s = o.size || 2.1, w = Math.max(...rows.map(r => textW(r, s))) + 0.6, h = rows.length * s * 1.25 + 0.2, near = o.r ?? 2; let best = null;
      const cand = o.center ? [[0, 0]] : []; for (const m of o.rings || [0, 1.4, 3, 5, 7.5, 10.5]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) cand.push([dx * (near + m + w / 2), dy * (near + m + h / 2)]);
      for (let i = 0; i < cand.length; i++) { const cx = x + cand[i][0], cy = y + cand[i][1], c = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]; if (c[0] < this.bounds.x || c[2] > this.bounds.x + this.bounds.w || c[1] < this.bounds.y || c[3] > this.bounds.y + this.bounds.h) continue; if (o.out?.some(q => c[2] > q[0] && c[0] < q[2] && c[3] > q[1] && c[1] < q[3])) continue; if (o.within && (c[0] < o.within[0] || c[2] > o.within[2] || c[1] < o.within[1] || c[3] > o.within[3])) continue;
        const ov = over(c), own = Math.hypot(cx - x, cy - y), steal = anchors.some(a => (a[0] !== x || a[1] !== y) && Math.hypot(cx - a[0], cy - a[1]) < own * .8), v = ov * 10 + i * 0.012 + (steal ? .35 : 0); if (!best || v < best.v) best = { v, cx, cy, c }; if (!ov && !steal) break; } // steal: 남의 기호에 더 가까운 자리
      if (!best) { best = { cx: x, cy: y, c: [x - w / 2, y - h / 2, x + w / 2, y + h / 2] }; }
      if (o.lead && Math.hypot(best.cx - x, best.cy - y) > near + 3.4 + w / 2) out += line(x, y, Math.max(best.c[0], Math.min(x, best.c[2])), Math.max(best.c[1], Math.min(y, best.c[3])), { w: LW.hair, color: o.fill });
      rows.forEach((r, i) => out += text(best.cx, best.cy - h / 2 + 0.1 + s * 1.25 * (i + 0.5), r, { size: s, mid: true, bold: o.bold, fill: o.fill, bg: o.bg }));
      this.block(...best.c);
    }
    this.q = []; return out;
  }
}
export function roomNames(floor, t, lab, extra = () => null, o = {}) {
  for (const r of floor.rooms) { const b = inner(floor, r), more = extra?.(r);
    lab.add(t.X(b.x + b.w / 2), t.Y(b.y + b.h / 2), [r.name, ...(more ? [].concat(more) : [])], { size: 2.4, center: true, r: 1, pri: 5, bg: true, fill: '#333', within: [t.X(b.x), t.Y(b.y), t.X(b.x + b.w), t.Y(b.y + b.h)], ...o }); }
}
/** 벽도 글자가 피할 대상으로 등록 */
export const blockWalls = (floor, t, lab) => floor.walls.forEach(w => { const T = w.thick / 2; w.dir === 'h' ? lab.seg([t.X(w.a), t.Y(w.at)], [t.X(w.b), t.Y(w.at)], t.L(T)) : lab.seg([t.X(w.at), t.Y(w.a)], [t.X(w.at), t.Y(w.b)], t.L(T)); });

/** 직각 배관: src에서 등뼈(spine)를 따라 각 목표로. rects(층 바닥)를 주면 건물 밖으로 나가지 않는 길을 고른다 → {orient, at, runs:[{pts, len, target}]} */
export function spine(src, targets, rects) {
  const out = pts => { let n = 0; if (rects) pts.slice(1).forEach((p, i) => { const q = pts[i], L = Math.hypot(p[0] - q[0], p[1] - q[1]), k = Math.ceil(L / 200); for (let j = 1; j < k; j++) { const x = q[0] + (p[0] - q[0]) * j / k, y = q[1] + (p[1] - q[1]) * j / k; if (!rects.some(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) n++; } }); return n * 200; };
  const all = [src, ...targets], mid = rects ? rects.flatMap(r => [[r.x + 300, r.y + 300], [r.x + r.w - 300, r.y + r.h - 300], [r.x + r.w / 2, r.y + r.h / 2]]) : []; let best = null;
  for (const orient of ['h', 'v']) { const h = orient === 'h';
    for (const at of new Set(all.map(p => h ? p.y : p.x).concat(mid.map(p => h ? p[1] : p[0])))) {
      const runs = targets.map(p => { const pts = h ? [[src.x, src.y], [src.x, at], [p.x, at], [p.x, p.y]] : [[src.x, src.y], [at, src.y], [at, p.y], [p.x, p.y]]; return { target: p, pts, len: plen(pts) }; });
      const vals = targets.map(p => h ? p.x : p.y).concat(h ? src.x : src.y), draw = Math.max(...vals) - Math.min(...vals) + all.reduce((a, p) => a + Math.abs((h ? p.y : p.x) - at), 0); // 그려지는 선 길이
      const v = draw + runs.reduce((a, r) => a + r.len * .15 + out(r.pts) * 20, 0); if (!best || v < best.v) best = { v, orient, at, runs }; } }
  return best;
}
export const plen = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
/** 범례: items=[[svg그리기(x,y), '설명'],...] */
export function legend(x, y, items, { cols = 1, w = 60, row = 5.6, title = '범례', size = 2.3 } = {}) {
  let s = text(x, y, title, { size: 3, bold: true, anchor: 'start' }) + line(x, y + 1.4, x + w * cols, y + 1.4, { w: LW.thin }); const per = Math.ceil(items.length / cols);
  items.forEach(([f, label], i) => { const cx = x + Math.floor(i / per) * w + 5, cy = y + 5.4 + (i % per) * row; s += f(cx, cy) + text(cx + 6.5, cy, label, { size, anchor: 'start', mid: true }); });
  return s;
}
export const legendH = (n, cols = 1, row = 5.6) => 5 + Math.ceil(n / cols) * row;
/** 층이 하나면 'E-101', 여럿이면 2층부터 'E-101-2' */
export const noOf = (base, f) => f.index ? `${base}-${f.index + 1}` : base;
export const liveFloors = d => d.floors.filter(f => f.rooms.length);
