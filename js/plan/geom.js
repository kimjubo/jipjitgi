// 평면 편집 순수 함수. DOM 없음. floors(모델의 house.floors)를 직접 고친다. 단위 mm.
import { ROOM_TYPES, wallsOf, uid, derive, unionRects, bboxOf } from '../core/model.js';
export const GRID = 100, MIN = 600;
export const snap = (v, g = GRID) => Math.round(v / g) * g;
export const clone = o => JSON.parse(JSON.stringify(o));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const near = (a, b) => Math.abs(a - b) < 60; // derive()와 같은 허용 오차
export const overlap = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
export const findRoom = (floor, id) => floor.rooms.find(r => r.id === id);

/** 방 추가 팔레트의 기본 크기(벽 중심선) */
export const ROOM_SIZE = { living: [4800, 4200], kitchen: [3600, 3600], master: [3900, 4200], bed: [3300, 3600], bath: [1800, 2400], entry: [1800, 1800], hall: [1200, 3600], dress: [2100, 2400],
  utility: [1800, 2400], study: [2700, 3000], stairs: [2100, 3600], lift: [1900, 1900], storage: [1800, 1800], boiler: [1500, 1800], void: [3000, 3000], shop: [6000, 6000], office: [5000, 5000], core: [1800, 3000], etc: [2400, 2400] };
/** 문·창 팔레트. ext:true 는 바깥벽 전용 */
export const OPENINGS = [
  { key: 'front', label: '현관문', kind: 'door', style: '현관문', w: 1000, h: 2100, sill: 0, ext: true },
  { key: 'hinged', label: '여닫이문', kind: 'door', style: '여닫이문', w: 900, h: 2100, sill: 0 },
  { key: 'slide', label: '미닫이문', kind: 'door', style: '미닫이문', w: 900, h: 2100, sill: 0 },
  { key: 'mid', label: '중문', kind: 'door', style: '중문', w: 1200, h: 2100, sill: 0 },
  { key: 'open', label: '벽 트기', kind: 'open', style: '오픈', w: 1800, h: 2400, sill: 0 },
  { key: 'big', label: '거실 큰 창', kind: 'window', style: '미서기창', w: 3000, h: 2100, sill: 100, ext: true },
  { key: 'slidewin', label: '미서기창', kind: 'window', style: '미서기창', w: 1800, h: 1500, sill: 700, ext: true },
  { key: 'project', label: '프로젝트창', kind: 'window', style: '프로젝트창', w: 600, h: 900, sill: 1300, ext: true },
  { key: 'fix', label: '고정창', kind: 'window', style: '고정창', w: 900, h: 1500, sill: 700, ext: true }
];
export const STYLES = { door: ['현관문', '유리문', '여닫이문', '양여닫이문', '미닫이문', '중문'], window: ['미서기창', '프로젝트창', '시스템창(틸트턴)', '고정창'], open: ['오픈'] };

/* ---------- 자석 ---------- */
/** values(움직이는 변들) 중 cands 에 tol 안으로 가장 가까운 것 → {d, at} | null */
export function magnet(values, cands, tol) {
  let best = null;
  for (const v of values) for (const c of cands) { const d = c - v; if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: c }; }
  return best;
}
/** 자석이 붙을 선 좌표 모음. skip=자기 자신 id 들 */
export function edgeLines(rooms, skip = []) {
  const rs = rooms.filter(r => !skip.includes(r.id));
  return { xs: [...new Set(rs.flatMap(r => [r.x, r.x + r.w]))], ys: [...new Set(rs.flatMap(r => [r.y, r.y + r.h]))] };
}

/* ---------- 개구부 ---------- */
/** 개구부가 방의 어느 변에 있나 → 'N'|'S'|'W'|'E'|null */
export function sideOf(r, o) {
  if (o.dir === 'h') return o.x > r.x && o.x < r.x + r.w ? (near(o.y, r.y) ? 'N' : near(o.y, r.y + r.h) ? 'S' : null) : null;
  return o.y > r.y && o.y < r.y + r.h ? (near(o.x, r.x) ? 'W' : near(o.x, r.x + r.w) ? 'E' : null) : null;
}
const centerOf = o => o.dir === 'h' ? o.x : o.y, lineOf = o => o.dir === 'h' ? o.y : o.x;
const setOn = (o, w, c) => { o.dir = w.dir; if (w.dir === 'h') { o.x = c; o.y = w.at; } else { o.y = c; o.x = w.at; } };
const segFor = (walls, o) => walls.find(w => w.dir === o.dir && near(w.at, lineOf(o)) && centerOf(o) > w.a && centerOf(o) < w.b);
const fitsIn = (w, o) => w && centerOf(o) - o.w / 2 >= w.a && centerOf(o) + o.w / 2 <= w.b;
/** 벽이 변해서 삐져나온 개구부를 같은 줄의 맞는 벽으로 당겨 넣는다(전에 멀쩡하던 것만). 벽 트기는 폭도 벽에 맞춰 줄인다 */
export function refit(before, after, system) {
  const W0 = wallsOf(before, system), W1 = wallsOf(after, system), old = new Map(before.openings.map(o => [o.id, o]));
  for (const o of after.openings) {
    const now = segFor(W1, o); if (fitsIn(now, o)) { setOn(o, now, centerOf(o)); continue; }
    const p = old.get(o.id), was = p && segFor(W0, p); if (!fitsIn(was, p || o)) continue;
    let best = null;
    for (const w of W1) { if (w.dir !== o.dir || !near(w.at, lineOf(o)) || (w.len < o.w && (o.kind !== 'open' || w.len < 900))) continue;
      const W = Math.min(o.w, w.len < o.w ? w.len - 200 : o.w), c = clamp(centerOf(o), w.a + W / 2, w.b - W / 2), score = Math.abs(c - centerOf(o)) + (w.rooms.some(id => id && was.rooms.includes(id)) ? 0 : 2000);
      if (score < 3000 && (!best || score < best.score)) best = { w, c, W, score }; }
    if (best) o.w = best.W, setOn(o, best.w, best.c);
  }
}
/** 벽 구간 w 에 폭 width 를 놓을 때 원하는 중심 want 에 가장 가까운 빈 자리. 없으면 null */
export function slotOn(w, width, want, others = [], step = 50) {
  const pad = w.len >= width + 300 ? 150 : 0, cuts = others.filter(o => o.dir === w.dir && near(lineOf(o), w.at)).map(o => [centerOf(o) - o.w / 2, centerOf(o) + o.w / 2]).filter(c => c[1] > w.a && c[0] < w.b).sort((a, b) => a[0] - b[0]);
  let from = w.a + pad, best = null;
  for (const [a, b] of [...cuts, [w.b - pad, Infinity]]) {
    if (a - from >= width) { const lo = from + width / 2, hi = a - width / 2, c = clamp(snap(want, step), lo, hi); if (best === null || Math.abs(c - want) < Math.abs(best - want)) best = c; }
    from = Math.max(from, b);
  }
  return best;
}
/** 점에서 가장 가까운 벽 → {w, dist, c} */
export function nearestWall(walls, x, y, ok = () => true) {
  let best = null;
  for (const w of walls) { if (!ok(w)) continue; const c = w.dir === 'h' ? x : y, p = w.dir === 'h' ? y : x, d = Math.hypot(p - w.at, c - clamp(c, w.a, w.b)); if (!best || d < best.dist) best = { w, dist: d, c }; }
  return best;
}
export function makeOpening(preset, w, c) { const o = { id: uid('o'), kind: preset.kind, style: preset.style, x: 0, y: 0, dir: w.dir, w: preset.w, h: preset.h, sill: preset.sill, flip: 0 }; setOn(o, w, c); return o; }
/** 개구부를 벽 w 의 want 근처로 옮긴다. 성공 여부 반환 */
export function moveOpening(floor, id, w, want) { const o = floor.openings.find(v => v.id === id), c = slotOn(w, o.w, want, floor.openings.filter(v => v.id !== id)); if (c === null) return false; setOn(o, w, c); return true; }
/** 폭 바꾸기. end: -1=시작쪽 끝을 at 으로, 1=끝쪽을 at 으로 */
export function stretchOpening(floor, id, end, at, wall) {
  const o = floor.openings.find(v => v.id === id), c = centerOf(o), fixed = c - end * o.w / 2, cuts = floor.openings.filter(v => v.id !== id && v.dir === o.dir && near(lineOf(v), lineOf(o)));
  let lim = end > 0 ? wall.b : wall.a; for (const v of cuts) { const e = centerOf(v) - end * v.w / 2; if (end > 0 ? e >= fixed && e < lim : e <= fixed && e > lim) lim = e; }
  const w = clamp(snap((at - fixed) * end), Math.min(400, (lim - fixed) * end), (lim - fixed) * end); o.w = w; setOn(o, wall, fixed + end * w / 2);
}

/* ---------- 방 이동·크기 ---------- */
/** 같은 자리·같은 크기로 겹쳐 있는 다른 층 계단·엘리베이터(함께 움직인다) → [[층 index, 방 id]] */
export function linked(floors, fi, id) {
  const r = findRoom(floors[fi], id), out = [[fi, id]]; if (!r || !['stairs', 'lift'].includes(r.type)) return out;
  floors.forEach((f, i) => { if (i !== fi) f.rooms.forEach(q => { if ((q.type === r.type || (r.type === 'stairs' && q.type === 'void')) && q.x === r.x && q.y === r.y && q.w === r.w && q.h === r.h) out.push([i, q.id]); }); });
  return out;
}
const withRefit = (floor, system, fn) => { const before = clone(floor); fn(); refit(before, floor, system); };
export function moveRoom(floors, fi, id, dx, dy, system) {
  if (!dx && !dy) return;
  for (const [i, rid] of linked(floors, fi, id)) withRefit(floors[i], system, () => { const f = floors[i], r = findRoom(f, rid), mine = f.openings.filter(o => sideOf(r, o)); r.x += dx; r.y += dy; mine.forEach(o => { o.x += dx; o.y += dy; }); });
}
/** side: 'E','SW' 같은 변 묶음. to: {x?, y?} 그 변이 갈 좌표 */
export function resizeRoom(floors, fi, id, side, to, system) {
  for (const [i, rid] of linked(floors, fi, id)) withRefit(floors[i], system, () => {
    const f = floors[i], r = findRoom(f, rid), old = { ...r }, on = f.openings.map(o => [o, sideOf(old, o)]).filter(v => v[1]);
    if (side.includes('E')) r.w = Math.max(MIN, to.x - r.x); if (side.includes('S')) r.h = Math.max(MIN, to.y - r.y);
    if (side.includes('W')) { const x2 = r.x + r.w; r.x = Math.min(to.x, x2 - MIN); r.w = x2 - r.x; } if (side.includes('N')) { const y2 = r.y + r.h; r.y = Math.min(to.y, y2 - MIN); r.h = y2 - r.y; }
    for (const [o, s] of on) { if (s === 'N') o.y = r.y; if (s === 'S') o.y = r.y + r.h; if (s === 'W') o.x = r.x; if (s === 'E') o.x = r.x + r.w; }
  });
}
/** 벽 한 줄에 물린 방 변들. 겹치는 변을 타고 이어진 것까지 → {edges:[{id, side:0|1, a, b}], a, b, min, max} (min/max=벽이 갈 수 있는 좌표) */
export function wallRun(floor, dir, at, a, b, full = false) { // full=끝이 맞닿은 옆 벽까지 한 줄로
  const h = dir === 'h', all = [];
  for (const r of floor.rooms) for (const side of [0, 1]) if (near(at, h ? r.y + side * r.h : r.x + side * r.w)) all.push({ id: r.id, side, a: h ? r.x : r.y, b: h ? r.x + r.w : r.y + r.h, size: h ? r.h : r.w });
  const got = new Set(), spans = [[a, b]]; let grew = true;
  while (grew) { grew = false; for (const e of all) if (!got.has(e) && spans.some(s => Math.min(s[1], e.b) - Math.max(s[0], e.a) > (full ? -1 : 1))) { got.add(e); spans.push([e.a, e.b]); grew = true; } }
  const edges = [...got]; let min = -Infinity, max = Infinity;
  for (const e of edges) if (e.side === 0) max = Math.min(max, at + e.size - MIN); else min = Math.max(min, at - e.size + MIN);
  return { dir, at, edges, a: Math.min(a, ...edges.map(e => e.a)), b: Math.max(b, ...edges.map(e => e.b)), min, max };
}
/** 벽 끌기: 물린 방 변을 전부 같이 민다. 나간 거리 반환 */
export function pushWall(floors, fi, run, to, system) {
  const f = floors[fi], h = run.dir === 'h', d = clamp(to, run.min, run.max) - run.at; if (!d) return 0;
  withRefit(f, system, () => {
    const ops = f.openings.filter(o => o.dir === run.dir && near(lineOf(o), run.at) && run.edges.some(e => centerOf(o) > e.a && centerOf(o) < e.b));
    for (const e of run.edges) { const r = findRoom(f, e.id); if (e.side === 0) { if (h) { r.y += d; r.h -= d; } else { r.x += d; r.w -= d; } } else if (h) r.h += d; else r.w += d; }
    ops.forEach(o => { if (h) o.y = run.at + d; else o.x = run.at + d; });
  });
  return d;
}

/* ---------- 추가·복제·삭제 ---------- */
export function newName(floors, base) { const names = new Set(floors.flatMap(f => f.rooms.map(r => r.name))); if (!names.has(base)) return base; let n = 2; while (names.has(`${base} ${n}`)) n++; return `${base} ${n}`; }
/** 방 자리 q 가 바깥 문·창을 가리나 */
const blocks = (q, o) => { const h = o.dir === 'h', c = centerOf(o), l = lineOf(o); return (h ? near(l, q.y) || near(l, q.y + q.h) : near(l, q.x) || near(l, q.x + q.w)) && c + o.w / 2 > (h ? q.x : q.y) && c - o.w / 2 < (h ? q.x + q.w : q.y + q.h); };
/** 기존 방 옆에 겹치지 않게 붙는 자리. 외곽이 덜 커지고 anchor 에 가깝고 창을 안 가리는 곳 우선 */
export function freeSpot(floor, w, h, anchor) {
  const rs = floor.rooms; if (!rs.length) return { x: 0, y: 0 };
  const bb = bboxOf(rs), ax = anchor ? anchor.x + anchor.w / 2 : bb.x + bb.w / 2, ay = anchor ? anchor.y + anchor.h / 2 : bb.y + bb.h / 2; let best = null;
  const xs = [...new Set(rs.flatMap(r => [r.x, r.x + r.w, r.x - w, r.x + r.w - w]))], ys = [...new Set(rs.flatMap(r => [r.y, r.y + r.h, r.y - h, r.y + r.h - h]))];
  for (const x of xs) for (const y of ys) {
    const q = { x, y, w, h }; if (rs.some(r => overlap(r, q))) continue;
    const touch = rs.reduce((s, r) => s + (near(r.x + r.w, x) || near(x + w, r.x) ? Math.max(0, Math.min(r.y + r.h, y + h) - Math.max(r.y, y)) : 0) + (near(r.y + r.h, y) || near(y + h, r.y) ? Math.max(0, Math.min(r.x + r.w, x + w) - Math.max(r.x, x)) : 0), 0);
    if (touch < 900) continue; const n = bboxOf([bb, q]), score = (n.w * n.h - bb.w * bb.h) / 1e4 + Math.hypot(x + w / 2 - ax, y + h / 2 - ay) * .5 - touch * .1 + floor.openings.filter(o => blocks(q, o)).length * 2500;
    if (!best || score < best.score) best = { x, y, score };
  }
  return best || { x: bb.x + bb.w, y: bb.y };
}
export function addRoom(floors, fi, type, at, size, system = '목구조') {
  const f = floors[fi], [w, h] = size || ROOM_SIZE[type] || ROOM_SIZE.etc, r = { id: uid('r'), name: newName(floors, type === 'void' ? '오픈 천장' : ROOM_TYPES[type].label), type, x: at.x, y: at.y, w, h };
  withRefit(f, system, () => f.rooms.push(r)); return r;
}
export function removeRoom(floors, fi, id) { const f = floors[fi], r = findRoom(f, id); f.openings = f.openings.filter(o => !sideOf(r, o)); f.rooms = f.rooms.filter(q => q.id !== id); }
const PASS = { hall: 6, living: 5, entry: 4, stairs: 4, kitchen: 3, utility: 1, master: 1, bed: 0, dress: 0, bath: -3, lift: -99, void: -99, shop: 2, office: 2, core: -9 };
/** 방에 문을 하나 달 가장 좋은 벽 → opening | null. 계단은 문 대신 벽을 튼다. front=true 면 바깥벽 현관문(id 없으면 아무 방) */
export function autoDoor(floor, id, system, front = false) {
  const r = findRoom(floor, id), base = front ? OPENINGS[0] : r?.type === 'stairs' ? { ...OPENINGS[4], w: 900 } : r?.type === 'lift' ? { ...OPENINGS[2] } : { ...OPENINGS[1], w: ['bath', 'utility'].includes(r?.type) ? 800 : 900 }; let best = null;
  for (const w of wallsOf(floor, system)) { if (w.ext !== front || (id && !w.rooms.includes(id))) continue; const q = findRoom(floor, w.rooms.find(v => v && v !== id));
    const c = slotOn(w, base.w, front ? (w.a + w.b) / 2 : w.a, floor.openings); if (c === null) continue;
    const s = (front && id ? 0 : PASS[q?.type] ?? 0) * 1000 + w.len / 10; if (!best || s > best.s) best = { s, w, c, q }; }
  if (best && best.q?.type === 'core' && r && !['core', 'stairs', 'lift'].includes(r.type)) return makeOpening({ ...OPENINGS[0], style: ['shop', 'office'].includes(r.type) ? '유리문' : '현관문', w: 1000 }, best.w, best.c); // 공용 복도와 만나는 문은 집의 경계다
  return best && makeOpening(base, best.w, best.c);
}
/** 바닥 1/10 이 되는 창을 바깥벽에. 남쪽(도면 아래)·긴 벽 우선. need=모자란 유리 ㎡ */
export function autoWindow(floor, id, system, need) {
  const r = findRoom(floor, id), wet = ROOM_TYPES[r.type]?.wet, base = wet ? OPENINGS[7] : OPENINGS[6]; let best = null;
  const height = need && !wet && need > 2.7 ? 2100 : base.h, sill = height === 2100 ? 100 : base.sill;
  for (const w of wallsOf(floor, system)) { if (!w.ext || !w.rooms.includes(id)) continue;
    let width = Math.max(600, Math.ceil((need ? need * 1.1e6 / height : base.w) / GRID) * GRID), c = null; const max = width; while (width >= 500 && (c = slotOn(w, width, (w.a + w.b) / 2, floor.openings)) === null) width -= 100; if (c === null) continue;
    const s = width / max * 5 + (w.face === 'S' ? 1.5 : w.face === 'E' ? 1 : 0) + w.len / 1e5; if (!best || s > best.s) best = { s, w, c, width }; }
  return best && makeOpening({ ...base, w: best.width, h: height, sill }, best.w, best.c);
}

/* ---------- 층 ---------- */
const renumber = floors => floors.forEach((f, i) => { if (/^\d+층$/.test(f.name)) f.name = `${i + 1}층`; });
/** how: 'copy' 아래층 그대로 | 'small' 계단+방 하나 */
export function addFloor(floors, how) {
  const low = floors[floors.length - 1], f = { id: uid('f'), name: `${floors.length + 1}층`, height: Math.min(low.height, 2900), ceiling: Math.min(low.ceiling, 2400), rooms: [], openings: [] };
  const st = low.rooms.filter(r => r.type === 'stairs'), lifts = low.rooms.filter(r => r.type === 'lift'), NAME = { entry: ['hall', '복도'], kitchen: ['living', '가족실'], living: ['living', '가족실'], utility: ['storage', '창고'], boiler: ['storage', '창고'], master: ['bed', '침실'] };
  floors.push(f);
  if (how === 'copy' && low.rooms.some(r => r.type === 'core')) { // 공용 복도가 있는 층은 집 현관문까지 그대로 올린다. 바깥으로 나가는 문만 뺀다
    const ext = wallsOf(low, '철근콘크리트').filter(w => w.ext); Object.assign(f, floors.length > 2 ? { height: low.height, ceiling: low.ceiling } : {});
    for (const r of low.rooms) if (r.type !== 'void') f.rooms.push({ ...r, id: uid('r') });
    for (const o of low.openings) if (o.kind === 'window' || !segFor(ext, o)) { const w = o.kind === 'window' && floors.length === 2 && o.sill < 900 ? { h: Math.min(o.h, 1200), sill: 900 } : {}; f.openings.push({ ...o, ...w, h: w.h || Math.min(o.h, f.ceiling), id: uid('o') }); }
  } else if (how === 'copy') {
    for (const r of low.rooms) { if (r.type === 'void') continue; const [type, name] = NAME[r.type] || [r.type, ROOM_TYPES[r.type].label]; f.rooms.push({ ...r, id: uid('r'), type, name: newName(floors, name) }); }
    for (const o of low.openings) if (o.style !== '현관문') { const w = o.kind === 'window' && o.sill < 900 ? { h: Math.min(o.h, 1200), sill: 900 } : {}; f.openings.push({ ...o, ...w, id: uid('o') }); }
  } else {
    st.forEach(r => f.rooms.push({ ...r, id: uid('r'), name: newName(floors, '계단') })); lifts.forEach(r => f.rooms.push({ ...r, id: uid('r') }));
    const big = low.rooms.filter(r => !ROOM_TYPES[r.type]?.wet && !['stairs', 'lift', 'void'].includes(r.type)).sort((a, b) => (st.length ? near2(b, st[0]) - near2(a, st[0]) : 0) || b.w * b.h - a.w * a.h)[0];
    f.rooms.push({ id: uid('r'), name: newName(floors, '침실'), type: 'bed', x: big?.x ?? 0, y: big?.y ?? 0, w: big?.w ?? 3600, h: big?.h ?? 3600 });
  }
  return f;
}
const near2 = (r, s) => Math.max(0, Math.min(r.x + r.w, s.x + s.w) - Math.max(r.x, s.x)) * +(near(r.y + r.h, s.y) || near(s.y + s.h, r.y)) + Math.max(0, Math.min(r.y + r.h, s.y + s.h) - Math.max(r.y, s.y)) * +(near(r.x + r.w, s.x) || near(s.x + s.w, r.x));
export function removeFloor(floors, fi) { if (floors.length > 1) { floors.splice(fi, 1); renumber(floors); } }

/* ---------- 집 전체 뒤집기·돌리기 ---------- */
/** how: 'x' 좌우 뒤집기 | 'y' 위아래 뒤집기 | 'r' 시계방향 90도. swingOf(o,w,f)→{v,h} 로 문 여는 방향을 그대로 보존 */
export function transformHouse(project, how, swingOf) {
  const H = project.house, d0 = derive(project), bb = bboxOf(d0.footprint), X = 2 * bb.x + bb.w, Y = 2 * bb.y + bb.h, turn = how === 'r';
  const pt = (x, y) => how === 'x' ? [X - x, y] : how === 'y' ? [x, Y - y] : [bb.x + bb.y + bb.h - y, bb.y + x - bb.x];
  const vec = (x, y) => how === 'x' ? [-x, y] : how === 'y' ? [x, -y] : [-y, x], want = new Map();
  d0.floors.forEach(f => f.walls.forEach(w => w.openings.forEach(o => { if (o.kind !== 'door') return; const s = swingOf(o, w, f), hz = w.dir === 'h'; want.set(o.id, { open: vec(hz ? 0 : s.v, hz ? s.v : 0), hinge: vec(hz ? s.h : 0, hz ? 0 : s.h) }); })));
  for (const f of H.floors) {
    for (const r of f.rooms) { const a = pt(r.x, r.y), b = pt(r.x + r.w, r.y + r.h); Object.assign(r, { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }); }
    for (const o of f.openings) { [o.x, o.y] = pt(o.x, o.y); if (turn) o.dir = o.dir === 'h' ? 'v' : 'h'; }
  }
  derive(project).floors.forEach((f, i) => f.walls.forEach(w => w.openings.forEach(o => { const t = want.get(o.id); if (!t) return; const hz = w.dir === 'h', src = H.floors[i].openings.find(v => v.id === o.id);
    for (let n = 0; n < 4; n++) { const s = swingOf({ ...o, flip: n }, w, f); if ((hz ? t.open[1] : t.open[0]) === s.v && (hz ? t.hinge[0] : t.hinge[1]) === s.h) { src.flip = n; break; } } })));
  const ro = H.roof, L = { x: { E: 'W', W: 'E' }, y: { N: 'S', S: 'N' }, r: { N: 'E', E: 'S', S: 'W', W: 'N' } }[how]; ro.low = L[ro.low] || ro.low; if (turn) ro.ridge = ro.ridge === 'x' ? 'y' : 'x';
}
/** 집을 대지 가운데로(100mm 단위) */
export function centerOnSite(project) { const P = project.site.poly, rs = unionRects(project.house.floors.flatMap(f => f.rooms)); if (!rs.length) return; const b = bboxOf(rs), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  project.house.pos = { x: snap((Math.min(...xs) + Math.max(...xs)) / 2 - b.x - b.w / 2), y: snap((Math.min(...ys) + Math.max(...ys)) / 2 - b.y - b.h / 2) }; }
