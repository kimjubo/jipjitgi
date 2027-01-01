// 급수·배수·난방·환기 자동 배관 계산. 그리기는 ../mep.js. 단위 실제 mm.
import { inner, mainDoor, openingsOf, spine, plen } from './base.js';
import { allFixtures } from './fixtures.js';
import { bboxOf } from '../../core/model.js';
import { subsOf, byFloor, isHome } from './split.js';
const sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
const HEAT_NO = ['stairs', 'lift', 'boiler', 'storage', 'entry', 'void']; // 물량표(boq)와 같은 기준

/* ---------- 급수·급탕: 분배기에서 기구마다 단독 배관 ---------- */
export function supplyModel(project, d) {
  const subs = subsOf(d); if (subs) { // 집마다 계량기·분배기가 따로라 집마다 계산하고 층별로 모은다
    const L = subs.map(s => ({ u: s.unit, fl: supplyModel(project, s).floors })), fx = allFixtures(d), floors = byFloor(d, L.map(q => q.fl.map(x => ({ ...x, unit: q.u, own: x.up === 0 })))).map(({ floor, parts }) => { let no = 0; const runs = parts.flatMap(x => x.runs.map(r => ({ ...r, unit: x.unit, no: r.no ? ++no : '' }))); return { floor, list: fx.find(x => x.floor === floor).list, parts, src: parts[0].src, sp: { runs }, runs, up: floor.z0 - floor.z0 }; });
    return { floors, fixtures: fx, units: L.filter(q => q.fl.length) }; }
  const fx = allFixtures(d); let base = null; const L1 = [];
  for (const { list } of fx.slice(0, 1)) {
    const bo = list.find(q => q.type === 'boiler'); if (bo && !base) base = { x: bo.x + bo.n[0] * 450, y: bo.y + bo.n[1] * 450 };
  }
  // 위층: 젖은 방 귀퉁이에 입상관을 세우고, 1층에서는 그 자리까지 관을 끌고 간다
  const F1 = fx[0]?.floor, on1 = (x, y) => F1.rects.some(r => x > r.x + 100 && x < r.x + r.w - 100 && y > r.y + 100 && y < r.y + r.h - 100), risers = new Map(); if (!base && fx[0]) { const c = fx[0].list.find(q => q.cold), b = inner(F1, F1.rooms[0]); base = c ? { x: c.x + c.n[0] * 400, y: c.y + c.n[1] * 400 } : { x: b.x + 300, y: b.y + 300 }; }
  for (const { floor, list } of fx.slice(1)) { const c = list.filter(q => q.cold); if (!c.length) continue; const b = inner(floor, c[0].room), pts = [[b.x + 120, b.y + 120], [b.x + b.w - 120, b.y + 120], [b.x + 120, b.y + b.h - 120], [b.x + b.w - 120, b.y + b.h - 120]].sort((p, q) => (on1(...q) - on1(...p)) || Math.abs(p[0] - base.x) + Math.abs(p[1] - base.y) - Math.abs(q[0] - base.x) - Math.abs(q[1] - base.y)); risers.set(floor, { x: pts[0][0], y: pts[0][1] }); }
  const rise = q => ({ shower: 1000, basin: 550, wc: 200, sink: 550, wash: 1100, boiler: 1200, riser: 0 })[q.type] || 500, rlen = new Map(); let no = 0;
  for (const { floor, list } of fx) {
    const first = floor === F1, rs = first ? [...risers].map(([f, p]) => ({ ...p, type: 'riser', name: `${f.name} 입상관`, cold: 1, hot: 1, floor: f, room: { name: '' } })) : [], cold = list.filter(q => q.cold).concat(rs), src = first ? base : risers.get(floor); if (!cold.length || !src) continue;
    const sp = spine(src, cold, floor.rects), up = floor.z0 - F1.z0; sp.runs.forEach(r => { if (r.target.type === 'riser') rlen.set(r.target.floor, r.len); });
    const runs = sp.runs.map(r => { const q = r.target, L = (r.len + rise(q) + up + (rlen.get(floor) || 0) + 500) * 1.05, x = q.type === 'riser'; return { ...r, q, no: x ? '' : ++no, hot: !!q.hot, lenC: L, lenH: q.hot ? L : 0 }; });
    L1.push({ floor, list, src, sp, runs, up });
  }
  return { floors: L1, fixtures: fx };
}
/** 기구 동시사용을 아주 거칠게 본 인입 관경(기준값) */
export const mainSize = n => n > 14 ? '25A' : '20A';

/* ---------- 오배수: 젖은 방마다 외벽으로 빼서 밖의 받이로 모은다 ---------- */
export function drainModel(project, d) {
  const fx = allFixtures(d), g = fx[0]; if (!g) return null; const b = subsOf(d) ? bboxOf(d.floors.flatMap(f => f.rects)) : d.floors[0].rooms.length ? d.floors[0].bbox : g.floor.bbox, F = project.house.foundation;
  const groups = fx.flatMap(({ floor, list }) => floor.rooms.map(r => ({ floor, room: r, list: list.filter(q => q.room === r && q.drain) })).filter(x => x.list.length));
  if (!groups.length) return { fx, groups: [], pits: [], side: 'N' };
  const c = q => ({ x: sum(q.list, f => f.x) / q.list.length, y: sum(q.list, f => f.y) / q.list.length }), D = { N: p => p.y - b.y, S: p => b.y + b.h - p.y, W: p => p.x - b.x, E: p => b.x + b.w - p.x };
  const side = ['N', 'W', 'E', 'S'].map(s => [s, sum(groups, q => D[s](c(q))) + (s === 'S' ? 3000 : 0)]).sort((p, q) => p[1] - q[1])[0][0], h = side === 'N' || side === 'S', out = { N: -1, S: 1, W: -1, E: 1 }[side];
  const edge = { N: b.y, S: b.y + b.h, W: b.x, E: b.x + b.w }[side], line = edge + out * 1400; // 외부 본관: 벽 중심에서 1.4m
  const slope = dia => dia >= 75 ? 1 / 100 : 1 / 50;
  for (const q of groups) { // 방 안: 양변기(있으면) 기준 줄기 하나 → 밖
    const main = q.list.find(f => f.soil) || q.list[0]; q.main = main; q.dia = main.soil ? 100 : 75; q.exit = h ? main.x : main.y; q.up = q.floor !== g.floor;
    q.branches = q.list.filter(f => f !== main).map(f => { const j = h ? [q.exit, f.y] : [f.x, q.exit], pts = [[f.x, f.y], j]; return { f, pts, len: plen(pts), dia: f.drain, slope: slope(f.drain) }; });
    const far = h ? [q.exit, side === 'N' ? Math.max(...q.list.map(f => f.y)) : Math.min(...q.list.map(f => f.y))] : [side === 'W' ? Math.max(...q.list.map(f => f.x)) : Math.min(...q.list.map(f => f.x)), q.exit];
    q.stack = h ? [q.exit, side === 'N' ? inner(q.floor, q.room).y + 160 : inner(q.floor, q.room).y + inner(q.floor, q.room).h - 160] : [side === 'W' ? inner(q.floor, q.room).x + 160 : inner(q.floor, q.room).x + inner(q.floor, q.room).w - 160, q.exit];
    q.start = far; q.end = h ? [q.exit, line] : [line, q.exit]; q.len = plen([far, q.end]); q.slope = slope(q.dia);
  }
  // 받이: 출구가 700mm 안이면 하나로 합친다
  const ex = [...groups].sort((a, b) => a.exit - b.exit), pits = []; for (const q of ex) { const l = pits[pits.length - 1]; if (l && q.exit - l.at < 700) l.groups.push(q); else pits.push({ at: q.exit, groups: [q] }); }
  pits.forEach(p => { p.xy = h ? [p.at, line] : [line, p.at]; });
  const lo = h ? b.x : b.y, hi = lo + (h ? b.w : b.h), toHi = hi - pits[pits.length - 1].at <= pits[0].at - lo; if (!toHi) pits.reverse();
  const E = toHi ? hi + 1500 : lo - 1500, end = { at: E, xy: h ? [E, line] : [line, E], end: true }; pits.push(end);
  // 관저 높이: 지반(GL)에서 아래로. 첫 받이 = 방에서 가장 멀리서 오는 관이 기초판 아래로 떨어진 높이
  const slab = (F.thick || 300) - F.height, start = Math.max(450, slab + 300); let inv = 0;
  pits.forEach((p, i) => { p.no = p.end ? '끝받이' : '받이' + (i + 1); if (i) { const len = Math.abs(p.at - pits[i - 1].at), drop = len / 100; p.from = pits[i - 1]; p.len = len; p.drop = drop; inv = Math.max(inv + drop, 0); } p.inv = Math.max(inv, p.groups ? start + Math.max(...p.groups.map(q => q.len * q.slope)) : 0); inv = p.inv; });
  if (subsOf(d)) for (const q of groups) if (q.up) { const o = groups.find(z => z.up && z !== q && z.floor.index < q.floor.index && !z.over && Math.hypot(z.stack[0] - q.stack[0], z.stack[1] - q.stack[1]) < 400); if (o) { q.over = o; (o.tops ||= []).push(q.floor.name); } } // 위아래로 겹친 집은 입상관 하나를 같이 쓴다
  return { fx, b, groups, pits, side, out, h, line, septic: /정화조|오수|개인/.test(project.site.sewer || '정화조'), toHi };
}

/* ---------- 바닥 난방 ---------- */
export const LOOP_MAX = 80000, SP = 200;
/** 사각형 안 되돌이 코일. 공급·환수가 같은 귀퉁이(corner: [왼쪽?,위쪽?])로 나온다 */
export function coil(b, [left, top], s = SP) {
  const x0 = 0, W = b.w, H = b.h, rot = H > W, w = rot ? H : W, h = rot ? W : H; let n = Math.max(2, Math.floor(h / s) + 1); if (n % 2) n--; const dy = h / Math.max(1, n - 1), pts = [];
  for (let i = 0; i < n; i++) { const y = i * dy, L = i === 0 ? x0 : s, R = w; i % 2 ? pts.push([R, y], [L, y]) : pts.push([L, y], [R, y]); }
  pts.push([0, (n - 1) * dy], [0, Math.min(s * .6, dy * .6)]); // 환수관은 바깥 열로 되돌아온다
  return pts.map(([u, v]) => { let x = rot ? v : u, y = rot ? u : v; if (!left) x = W - x; if (!top) y = H - y; return [b.x + x, b.y + y]; });
}
function doorPath(floor, from, room) { // 분배기 방 → 문들을 지나 목표 방까지 최단
  const Q = [{ r: from.room, p: [from.x, from.y], len: 0, path: [[from.x, from.y]], dirs: [null] }], best = new Map();
  while (Q.length) { Q.sort((a, b) => a.len - b.len); const c = Q.shift(); if (best.has(c.r.id)) continue; best.set(c.r.id, c); if (c.r.id === room.id) return c;
    for (const o of openingsOf(floor, c.r)) if (o.other && o.o.kind !== 'window' && !best.has(o.other.id)) { let e = o.c; if (o.o.w > 1500) { const h = o.w.dir === 'h', t = c.p[h ? 0 : 1], k = o.o.w / 2 - 300, v = Math.max(-k, Math.min(k, t - o.c[h ? 0 : 1])); e = h ? [o.c[0] + v, o.c[1]] : [o.c[0], o.c[1] + v]; }
      Q.push({ r: o.other, p: e, len: c.len + Math.abs(e[0] - c.p[0]) + Math.abs(e[1] - c.p[1]), path: [...c.path, e], dirs: [...c.dirs, o.w.dir] }); } }
  const b = inner(floor, room), e = [b.x + b.w / 2, b.y + b.h / 2]; return { r: room, p: e, len: Math.abs(e[0] - from.x) + Math.abs(e[1] - from.y), path: [[from.x, from.y], e], dirs: [null, 'v'], through: true };
}
export function heatModel(project, d) {
  const subs = subsOf(d); if (subs) return subs.filter(isHome).flatMap(s => heatModel(project, s).map(x => ({ ...x, unit: s.unit, floor: d.floors[x.floor.index] }))).sort((a, b) => a.floor.index - b.floor.index); // 집마다 분배기. 가게와 공용에는 난방관 없음
  const fx = allFixtures(d);
  return fx.map(({ floor, list }) => {
    const rooms = floor.rooms.filter(r => !HEAT_NO.includes(r.type)), types = { utility: 1, kitchen: 1.05, dress: 1.1, storage: 1, boiler: 1, hall: 1.35, bath: 1.6 };
    let cand = floor.rooms.filter(r => types[r.type]).map(r => { const b = inner(floor, r), sk = list.find(q => q.room === r && q.type === 'sink'), D = mainDoor(floor, r), at = sk ? { x: sk.x, y: sk.y } : { x: b.x + b.w / 2 < (D?.c[0] ?? 0) ? b.x + 150 : b.x + b.w - 150, y: b.y + b.h / 2 < (D?.c[1] ?? 0) ? b.y + 250 : b.y + b.h - 250 }, m = { ...at, room: r }; return { ...m, cost: sum(rooms, q => doorPath(floor, m, q).len) * types[r.type] }; }).sort((a, b) => a.cost - b.cost)[0];
    if (!cand) { const r = floor.rooms[0], b = inner(floor, r); cand = { x: b.x + 200, y: b.y + 200, room: r }; }
    const loops = [], none = [];
    for (const r of rooms) {
      const b = inner(floor, r), fxs = list.filter(q => q.room === r), pad = 200, z = { x: b.x + pad, y: b.y + pad, w: b.w - 2 * pad, h: b.h - 2 * pad };
      // 싱크·보일러·세탁기 쪽 깊이는 빼고 깐다
      for (const s of ['N', 'S', 'W', 'E']) { const dp = Math.max(0, ...fxs.filter(q => q.side === s && ['sink', 'fridge', 'boiler', 'wash'].includes(q.type)).map(q => q.type === 'boiler' ? 400 : 600)); if (!dp) continue; const k = Math.min(dp, (s === 'N' || s === 'S' ? z.h : z.w) - 400); if (k <= 0) continue; if (s === 'N') { z.y += k; z.h -= k; } if (s === 'S') z.h -= k; if (s === 'W') { z.x += k; z.w -= k; } if (s === 'E') z.w -= k; }
      if (z.w < 300 || z.h < 300) { none.push(r); continue; }
      const p = doorPath(floor, cand, r), e = p.p, est = z.w * z.h / SP + 2 * p.len, hz = z.w >= z.h;
      const cutBy = n => { const out = []; for (let i = 0; i < n; i++) { const gap = n > 1 ? 100 : 0, q = hz ? { x: z.x + z.w * i / n + (i ? gap : 0), y: z.y, w: z.w / n - (n > 1 ? gap * (i && i < n - 1 ? 2 : 1) : 0), h: z.h } : { x: z.x, y: z.y + z.h * i / n + (i ? gap : 0), w: z.w, h: z.h / n - (n > 1 ? gap * (i && i < n - 1 ? 2 : 1) : 0) };
        const cn = [e[0] <= q.x + q.w / 2, e[1] <= q.y + q.h / 2], pts = coil(q, cn), port = pts[0], lead = route([...p.path, port], [...p.dirs, null]), ll = man(lead); out.push({ room: r, part: n > 1 ? i + 1 : 0, pts, lead, leadLen: ll, coilLen: plen(pts), len: plen(pts) + 2 * ll, area: q.w * q.h / 1e6, through: p.through }); } return out; };
      // 실제로 그린 길이(왕복 포함)가 한도 안에 들 때까지 나눈다. 연결관만으로 한도 가까이 가면 더 나눠도 소용없어 멈춘다
      let n = Math.max(1, Math.ceil(est / LOOP_MAX)), part = cutBy(n); while (n < 12 && part.some(l => l.len > LOOP_MAX && l.coilLen > LOOP_MAX * .2)) part = cutBy(++n); loops.push(...part);
    }
    loops.forEach((l, i) => { l.no = 'H' + (i + 1); });
    return { floor, list, manifold: cand, loops, none };
  }).filter(m => m.loops.length);
}
/** 문을 벽에 직각으로 지나게 꺾는다. dirs=각 점이 놓인 벽 방향(h면 세로로 통과) */
function route(p, dirs) {
  const out = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], [A, B] = [dirs[i - 1], dirs[i]];
    if (A && B && A === B) { const m = 250; if (A === 'h') { const y = a[1] + Math.sign(b[1] - a[1] || 1) * m; out.push([a[0], y], [b[0], y]); } else { const x = a[0] + Math.sign(b[0] - a[0] || 1) * m; out.push([x, a[1]], [x, b[1]]); } }
    else if (A === 'h' || (!A && B === 'v')) out.push([a[0], b[1]]); else out.push([b[0], a[1]]);
    out.push(b); }
  return out;
}
const man = p => p.slice(1).reduce((s, q, i) => s + Math.abs(q[0] - p[i][0]) + Math.abs(q[1] - p[i][1]), 0);

/* ---------- 환기 ---------- */
export function ventModel(project, d) {
  const subs = subsOf(d); if (subs) { const L = subs.filter(s => s.unit.kind !== 'common').map(s => ({ u: s.unit, v: ventModel(project, s) })), floors = byFloor(d, L.map(q => q.v.floors.map(x => ({ ...x, home: q.u, Q: q.v.Q })))).map(({ floor, parts }) => ({ ...parts[0], floor, parts, list: parts.flatMap(x => x.list), S: parts.flatMap(x => x.S.map(a => ({ ...a, unit: x.home }))), R: parts.flatMap(x => x.R.map(a => ({ ...a, unit: x.home }))) }));
    return { V: sum(L, q => q.v.V), Q: sum(L, q => q.v.Q), supQ: sum(L, q => q.v.supQ), floors, all: L.flatMap(q => q.v.all), units: L }; }
  const fx = allFixtures(d), all = fx.flatMap(({ floor }) => floor.rooms.filter(r => r.type !== 'void').map(r => ({ floor, r, vol: vol(floor, r) }))), V = sum(all, a => a.vol), Q = Math.ceil(V * .5 / 10) * 10;
  const sup = all.filter(a => ['living', 'master', 'bed', 'study', 'etc', 'shop', 'office'].includes(a.r.type)), sv = sum(sup, a => a.vol) || 1; sup.forEach(a => { a.q = Math.max(15, Math.round(Q * a.vol / sv / 5) * 5); });
  const supQ = sum(sup, a => a.q) || Q, ret = []; // 층마다 넣는 양 = 빼는 양
  for (const { floor } of fx) { const S = sup.filter(a => a.floor === floor), on = ts => all.filter(a => a.floor === floor && ts.includes(a.r.type)); if (!S.length) continue; const pick = [['hall', 'dress', 'kitchen', 'utility'], ['stairs'], ['entry']].map(on).find(l => l.length) || S.slice(0, 1), q0 = sum(S, a => a.q), rv = sum(pick, a => a.vol), R = pick.map(a => ({ ...a, q: Math.max(5, Math.round(q0 * a.vol / rv / 5) * 5) })); [...R].sort((a, b) => b.q - a.q)[0].q += q0 - sum(R, a => a.q); ret.push(...R); }
  const floors = fx.map(({ floor, list }) => { const ur = ['utility', 'boiler', 'storage', 'dress', 'hall', 'bath', 'kitchen'].map(t => floor.rooms.find(r => r.type === t)).find(Boolean) || floor.rooms[0], b = inner(floor, ur), unit = { x: b.x + b.w / 2, y: b.y + b.h * .5, room: ur };
    const ew = near(floor, unit), S = sup.filter(a => a.floor === floor), R = ret.filter(a => a.floor === floor), pt = (a, k) => { const q = inner(floor, a.r); return { x: q.x + q.w * k, y: q.y + q.h * (k < .5 ? .3 : .7), q: a.q, r: a.r }; };
    const ds = S.map(a => pt(a, .3)), dr = R.map(a => a.r === ur ? { x: unit.x, y: b.y + b.h - 250, q: a.q, r: a.r } : pt(a, .72));
    const fans = list.filter(q => q.type === 'wc').map(q => { const i = inner(floor, q.room), c = { x: i.x + i.w / 2 + (i.w > i.h ? 0 : i.w * .22), y: i.y + i.h * .42 }; return { ...c, room: q.room, name: '욕실팬', dia: 100, q: 80, out: near(floor, { ...c, room: q.room }) }; }).concat(list.filter(q => q.type === 'cook' || (q.type === 'sink' && !list.some(z => z.type === 'cook' && z.room === q.room))).map(q => ({ x: q.x, y: q.y, room: q.room, name: '레인지후드', dia: 150, q: 300, out: near(floor, { x: q.x, y: q.y, room: q.room }) })));
    const wv = ew.w.dir === 'h' ? unit.x : unit.y, A = ew.w.a + 350, B = ew.w.b - 350, c0 = Math.max(A + 800, Math.min(B - 800, wv)), vents = B - A >= 1600 ? [c0 - 800, c0 + 800] : [A, B];
    return { floor, list, unit, ew, vents, sup: S.length ? spine(unit, ds, floor.rects) : null, ret: R.length ? spine(unit, dr, floor.rects) : null, S, R, fans, q: sum(S, a => a.q) }; });
  return { V, Q, supQ, floors, all };
}
const vol = (f, r) => { const b = inner(f, r); return b.w * b.h * f.ceiling / 1e9; };
/** 가장 가까운 외벽 바깥 점. 창에서 떨어진 자리를 우선 */
function near(floor, p) {
  const c = (floor.walls.some(w => w.ext) ? floor : floor.real || floor).walls.filter(w => w.ext).map(w => { const v = Math.max(w.a + 250, Math.min(w.b - 250, w.dir === 'h' ? p.x : p.y)), pen = w.openings.some(o => Math.abs((w.dir === 'h' ? o.x : o.y) - v) < o.w / 2 + 150) ? 900 : 0, o = { N: -1, W: -1, S: 1, E: 1 }[w.face], T = w.thick / 2 + 60, xy = w.dir === 'h' ? [v, w.at + o * T] : [w.at + o * T, v]; return { xy, face: w.face, w, d: Math.abs(w.at - (w.dir === 'h' ? p.y : p.x)) + pen + Math.abs(v - (w.dir === 'h' ? p.x : p.y)) + (w.rooms.includes(p.room?.id) ? 0 : 2500) }; });
  return c.sort((a, b) => a.d - b.d)[0];
}
export { sum, vol };
