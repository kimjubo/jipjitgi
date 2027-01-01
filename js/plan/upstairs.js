// 위층 올리기: 계단 자리를 찾고(없으면 만들고) 위층 안 세 가지를 만들어 검사한다. 순수 함수(DOM 없음). 배치 계산은 upstairs-layout.js
import { derive, wallsOf, wallThickness, ROOM_TYPES, MAX_FLOORS, uid, unionRects } from '../core/model.js';
import { stairSpec, innerRect } from '../drawings/plan-parts.js';
import { limits, coverageArea, lightGroups, checkRules } from '../engine/rules.js';
import { USES, useId, isComplex } from '../data/uses.js';
import { unitsOf, unitSummary } from '../core/units.js';
import { typicalFloor, repeatFloor, layoutKey, overUse, onFloor } from './repeat.js';
import { effectiveSite, houseInside, edgeGaps, roadNeeds, autoPlace } from '../engine/sitegeo.js';
import { checkStructure } from '../engine/structure.js';
import { reviewPlan, trueFace } from './advice.js';
import { clone, overlap, slotOn, makeOpening, autoDoor, autoWindow, findRoom, newName, OPENINGS, snap } from './geom.js';
import { layouts, frameOf, stairFoot, STAIR_W } from './upstairs-layout.js';
const SUN = { S: 1, E: .75, W: .45, N: .2 }, PUBLIC = ['hall', 'living', 'entry', 'kitchen'], preset = k => OPENINGS.find(o => o.key === k), SLEEP = ['bed', 'master'];
const isLift = r => r.type === 'lift', cOf = o => o.dir === 'h' ? o.x : o.y, lOf = o => o.dir === 'h' ? o.y : o.x, areaOf = rs => unionRects(rs).reduce((s, r) => s + r.w * r.h, 0) / 1e6;
const between = (walls, a, b) => walls.filter(w => w.rooms.includes(a) && w.rooms.includes(b)).sort((p, q) => q.len - p.len)[0];
const segOf = (walls, o) => walls.find(w => w.dir === o.dir && Math.abs(w.at - lOf(o)) < 60 && cOf(o) > w.a && cOf(o) < w.b);
export const floorName = n => `${n}층`;

/* ---------- 문·창 달기 ---------- */
function put(f, w, base, want) { const c = w && slotOn(w, base.w, want ?? (w.a + w.b) / 2, f.openings); if (c == null) return false; f.openings.push(makeOpening(base, w, c)); return true; }
/** 두 방 사이를 잇는다. kind: open(계단 끝 앞) side(계단 옆) wide(가족실 트기) hinge slide lift */
function join(f, sys, a, b, kind, S) {
  const w = between(wallsOf(f, sys), a, b); if (!w) return false; const H = f.ceiling, door = (k, width) => put(f, w, { ...preset(k), w: width }, w.a);
  if (kind === 'hinge') return door('hinged', 900) || door('slide', 900) || door('slide', 800);
  if (kind === 'slide' || kind === 'lift') return door('slide', kind === 'lift' ? 900 : 800) || door('slide', 800);
  if (kind === 'side') { const s = S.h >= S.w ? S.y + S.h : S.x, c = S.h >= S.w ? s - 620 : s + 620; if (c - 430 < w.a || c + 430 > w.b) return false; f.openings.push(makeOpening({ ...preset('open'), w: 850, h: H }, w, c)); return true; }
  const width = Math.min(w.len - (kind === 'open' ? 300 : 400), kind === 'open' ? 1700 : 3600); return width >= 850 && put(f, w, { ...preset('open'), w: snap(width, 50), h: H });
}
/** 위층 창: 창턱 0.9m, 바닥의 13%. 볕 좋은 벽부터 */
function windows(f, sys, id, north, need) {
  const r = findRoom(f, id), wet = r.type === 'bath' || r.type === 'utility', h = Math.min(1300, f.ceiling - 1000), walls = wallsOf(f, sys).filter(w => w.ext && w.rooms.includes(id)).sort((a, b) => SUN[trueFace(b.face, north)] * Math.min(b.len, 3000) - SUN[trueFace(a.face, north)] * Math.min(a.len, 3000));
  if (wet) { const w = walls.sort((a, b) => b.len - a.len)[0]; return w ? put(f, w, { ...preset('project'), h: 600, sill: Math.min(1600, f.ceiling - 700) }) : false; }
  let left = (need ?? r.w * r.h / 1e6 * .135) * 1e6 / h;
  for (const w of walls) { if (left <= 0) break; let W = Math.min(Math.max(900, Math.ceil(left / 100) * 100), Math.floor((w.len - 700) / 100) * 100, 3000); if (W >= 600 && put(f, w, { ...preset('slidewin'), w: W, h, sill: 900 })) left -= W; }
  return left <= 0;
}
/** 창 면적이 모자란 묶음에 창을 더 단다 */
function lighten(f, sys, north, upper) {
  for (let n = 0; n < 4; n++) { const walls = wallsOf(f, sys); f.openings.forEach(o => segOf(walls, o)?.openings.push(o)); const bad = lightGroups({ rooms: f.rooms.map(r => ({ ...r, area: r.w * r.h / 1e6 })), walls }).find(g => g.glass < g.area * .105 || g.vent < g.area * .052); if (!bad) return true;
    const need = Math.max(bad.area * .12 - bad.glass, bad.area * .056 - bad.vent, .4), rs = bad.ids.map(id => findRoom(f, id)).sort((a, b) => b.w * b.h - a.w * a.h); let ok = false;
    for (const r of rs) { if (upper) { const k = f.openings.length; windows(f, sys, r.id, north, need); ok = f.openings.length > k; } else { const o = autoWindow(f, r.id, sys, need); if (o) { f.openings.push(o); ok = true; } } if (ok) break; } if (!ok) return false; }
  return true;
}

/* ---------- 아래층에 계단 놓기 ---------- */
/** 방을 옮기거나 새 방을 놓은 뒤 벽에서 떨어진 문·창을 옮기고 빠진 것을 다시 단다. 못 고치면 null */
function mend(before, f, sys, north, S) {
  const W0 = wallsOf(before, sys), W1 = wallsOf(f, sys), lost = [], keep = [];
  for (const o of f.openings) {
    const was = segOf(W0, o), now = segOf(W1, o), sBad = now?.rooms.includes(S.id), at = c => now && c - o.w / 2 >= now.a - 1 && c + o.w / 2 <= now.b + 1; if (now && !sBad && at(cOf(o)) && now.ext === (was ? was.ext : now.ext)) { keep.push(o); continue; }
    const line = W1.filter(w => w.dir === o.dir && Math.abs(w.at - lOf(o)) < 60 && !w.rooms.includes(S.id) && was && w.ext === was.ext && w.rooms.some(id => id && was.rooms.includes(id)) && (was.ext || w.rooms.every(id => was.rooms.includes(id)))).sort((a, b) => b.len - a.len)[0], width = line && Math.min(o.w, o.kind === 'door' ? o.w : line.len - 400), c = line && width >= (o.kind === 'door' ? o.w : 500) ? slotOn(line, width, cOf(o), keep) : null;
    if (c != null) { keep.push({ ...o, w: width, x: o.dir === 'h' ? c : line.at, y: o.dir === 'h' ? line.at : c }); continue; }
    if (o.style === '현관문') return null; lost.push({ o, was });
  }
  f.openings = keep;
  for (const { o, was } of lost) { if (!was || o.kind === 'window') continue; const [a, b] = was.rooms, w = a && b && findRoom(f, a) && findRoom(f, b) && between(W1, a, b); if (!w) continue; const width = o.kind === 'open' ? Math.min(o.w, w.len - 400) : o.w; if (width >= 700) put(f, w, { ...o, w: width }); }
  for (const r of f.rooms) { if (r.type === 'void' || r.id === S.id) continue; const has = k => f.openings.some(o => (k === 'window') === (o.kind === 'window') && segOf(W1, o)?.rooms.includes(r.id)); if (!has('door')) { const o = autoDoor(f, r.id, sys); if (!o) return null; f.openings.push(o); }
    if (r.type === 'bath' && !has('window') && lost.some(v => v.o.kind === 'window' && v.was?.rooms.includes(r.id))) windows(f, sys, r.id, north); }
  return lighten(f, sys, north, false) ? f : null;
}
const MIN_LEFT = { living: 3000, kitchen: 2900, master: 3300, bed: 2700, study: 2700, etc: 2400, storage: 1200, dress: 1200, hall: 1200, utility: 1800 };
/** 계단을 놓을 수 있는 자리들 → [{S, rooms, from, how, cost}] (아직 문·창은 안 고친 상태) */
function stairSpots(f, sys, climate) {
  const out = [], rooms = f.rooms, half = wallThickness(sys, true, climate) / 2, L0 = 3600, L1 = 4300;
  for (const vert of [true, false]) {
    const T = frameOf(vert), rs = rooms.filter(r => r.type !== 'void').map(T.to), bb = { u0: Math.min(...rs.map(r => r.u0)), u1: Math.max(...rs.map(r => r.u1)), v0: Math.min(...rs.map(r => r.v0)), v1: Math.max(...rs.map(r => r.v1)) }, hits = q => rs.some(r => Math.min(r.u1, q.u1) - Math.max(r.u0, q.u0) > 1 && Math.min(r.v1, q.v1) - Math.max(r.v0, q.v0) > 1);
    const push = (S, extra, from, how, cost) => out.push({ S: T.back(S), extra: extra.map(e => ({ ...e, ...T.back(e) })), from, how, cost });
    /* 바깥에 붙이기 */
    for (const h of rs.filter(r => PUBLIC.includes(r.type))) {
      const hc = { hall: 0, living: 1, entry: 8, kitchen: 14 }[h.type], grow = q => { const a = (Math.max(bb.u1, q.u1) - Math.min(bb.u0, q.u0)) * (Math.max(bb.v1, q.v1) - Math.min(bb.v0, q.v0)), b = (bb.u1 - bb.u0) * (bb.v1 - bb.v0); return (a - b) / 1e6; };
      for (const u0 of new Set([h.u0, h.u1 - STAIR_W, ...rs.flatMap(r => [r.u0, r.u1 - STAIR_W])])) { const S = { u0, u1: u0 + STAIR_W, v0: h.v0 - L0, v1: h.v0 }; if (Math.min(S.u1, h.u1) - Math.max(S.u0, h.u0) < 1200 || hits(S)) continue; push(S, [], h.name, 'attach', 6 + hc + grow(S) * .25); }
      if (h.v1 - h.v0 >= 1200) for (const [u0, sd] of [[h.u1, 1], [h.u0 - STAIR_W, -1]]) for (const v1 of new Set([h.v0 + 1200, h.v1, ...rs.flatMap(r => [r.v0, r.v1])])) for (const len of new Set([L1, ...(v1 - bb.v0 > L1 && v1 - bb.v0 < 5200 ? [v1 - bb.v0] : [])])) { const S = { u0, u1: u0 + STAIR_W, v0: v1 - len, v1 }; if (v1 > h.v1 + 1 || v1 - 1200 < h.v0 - 1 || hits(S)) continue; push(S, [], h.name, 'attach', 5 + hc + grow(S) * .25 + (S.v0 < bb.v0 ? 1 : 0)); }
    }
    /* 방에서 떼어내기: 방 한쪽을 계단 폭만큼 */
    for (const r of rs) {
      if (['bath', 'entry', 'stairs', 'utility', 'boiler', 'lift'].includes(r.type)) continue; const D = r.v1 - r.v0, W = r.u1 - r.u0, pub = PUBLIC.includes(r.type); if (W < STAIR_W || D < L0) continue;
      const left = W - STAIR_W, min = MIN_LEFT[r.type] || 2400, whole = left < 1; let less, cost = 0;
      if (whole) { if (pub || r.type === 'master') continue; less = null; cost = 14; } else if (left >= min) { less = {}; cost = r.type === 'living' ? 9 + Math.max(0, 14 - left * D / 1e6) * 1.6 : r.type === 'hall' ? 1 : 9; } else if (['bed', 'study', 'etc', 'storage', 'dress'].includes(r.type) && left >= 1200) { less = left >= 2400 && D >= 2700 ? { type: 'study', name: '서재' } : { type: 'storage', name: '창고' }; cost = 15; } else continue;
      for (const at of whole ? [0] : [0, 1]) {
        const u0 = at ? r.u1 - STAIR_W : r.u0, u1 = u0 + STAIR_W, rest = less && { id: r.id, ...less, u0: at ? r.u0 : r.u0 + STAIR_W, u1: at ? r.u1 - STAIR_W : r.u1, v0: r.v0, v1: r.v1 }, base = rest ? [rest] : [{ id: r.id, gone: true }];
        const add = (S, more, c) => push(S, [...base, ...more], r.name, less?.type || !less ? 'swap' : 'carve', cost + c);
        if (D <= 5000) add({ u0, u1, v0: r.v0, v1: r.v1 }, [], (D - L0) / 1000);
        if (D - L0 >= 1200) { add({ u0, u1, v0: r.v1 - L0, v1: r.v1 }, [{ add: 'storage', name: '계단 옆 창고', u0, u1, v0: r.v0, v1: r.v1 - L0 }], 2); if (pub) add({ u0, u1, v0: r.v0, v1: r.v0 + L0 }, [{ add: 'hall', name: '계단 앞', host: r.id, u0, u1, v0: r.v0 + L0, v1: r.v1 }], 1); }
        if (pub && D > L1 + 1200) add({ u0, u1, v0: r.v1 - L1, v1: r.v1 }, [{ add: 'storage', name: '계단 옆 창고', u0, u1, v0: r.v0, v1: r.v1 - L1 }], 3);
      }
    }
  } void half;
  return out.sort((a, b) => a.cost - b.cost);
}
/** 자리 하나를 실제로 놓아 본다 → {floors, S, cost} | null */
function placeStair(p, spot, base) {
  const sys = p.house.system, north = p.site.north, floors = clone(p.house.floors), f = floors[floors.length - 1], before = clone(f), S = { id: uid('r'), name: '계단', type: 'stairs', ...spot.S }, changed = [S.id]; let hallId = null;
  for (const e of spot.extra) { if (e.gone) { f.rooms = f.rooms.filter(r => r.id !== e.id); continue; } if (e.add) { const r = { id: uid('r'), name: newName(floors, e.name), type: e.add, x: e.x, y: e.y, w: e.w, h: e.h }; f.rooms.push(r); changed.push(r.id); if (e.add === 'hall') hallId = [r.id, e.host]; continue; }
    const r = findRoom(f, e.id); Object.assign(r, { x: e.x, y: e.y, w: e.w, h: e.h }); if (e.type) { r.type = e.type; r.name = '\0'; r.name = newName(floors, e.name); } changed.push(r.id); }
  f.rooms.push(S); if (hallId && !join(f, sys, hallId[0], hallId[1], 'wide')) return null; if (!mend(before, f, sys, north, S)) return null;
  // 계단 입구: 끝 앞이 먼저, 안 되면 옆
  const T = frameOf(S.h >= S.w), s = T.to(S), rs = f.rooms.filter(r => PUBLIC.includes(r.type)).map(T.to), rank = r => PUBLIC.indexOf(r.type), foot = (() => { const d = derive({ ...p, house: { ...p.house, floors } }); return stairFoot(S, d.floors[d.floors.length - 1]); })(), d0 = foot.tread < 250;
  if (d0) return null; const front = rs.filter(r => Math.abs(r.v0 - s.v1) < 1 && Math.min(r.u1, s.u1) - Math.max(r.u0, s.u0) >= 1150).sort((a, b) => rank(a) - rank(b)), beside = foot.foot >= 780 ? rs.filter(r => (Math.abs(r.u0 - s.u1) < 1 || Math.abs(r.u1 - s.u0) < 1) && r.v1 >= s.v1 - 180 && r.v0 <= s.v1 - 1080).sort((a, b) => rank(a) - rank(b)) : [];
  if (!front.some(r => join(f, sys, S.id, r.id, 'open')) && !beside.some(r => join(f, sys, S.id, r.id, 'side', S))) return null;
  const q = { ...p, house: { ...p.house, floors } }, d = derive(q); if (d.warnings.some(w => !base.warn.has(w.msg) && !/대지/.test(w.msg)) || d.floors.at(-1).loops.length > base.loops) return null;
  const rv = reviewPlan(q, d); if (fresh(rv, base).length) return null; return { floors, S, cost: spot.cost + rv.items.length * .4 + Math.max(0, sunny(before, sys, north) - sunny(f, sys, north)) * 2.2 + (spot.how === 'attach' ? frontCost(before, S, north) : 0), changed, from: spot.from, how: spot.how };
}
/** 거실·침실에 드는 볕(유리 ㎡ × 방향). 계단실이 좋은 창을 가리면 줄어든다 */
function sunny(f, sys, north) { const W = wallsOf(f, sys); return f.openings.reduce((s, o) => { const w = o.kind === 'window' && segOf(W, o), r = w?.ext && findRoom(f, w.rooms.find(Boolean)); return s + (r ? o.w * o.h / 1e6 * SUN[trueFace(w.face, north)] * (r.type === 'living' ? 3 : SLEEP.includes(r.type) ? 1.5 : .5) : 0); }, 0); }
/** 계단실이 마당 쪽(남쪽)으로 튀어나온 만큼 감점 */
function frontCost(f, S, north) { const x0 = Math.min(...f.rooms.map(r => r.x)), y0 = Math.min(...f.rooms.map(r => r.y)), x1 = Math.max(...f.rooms.map(r => r.x + r.w)), y1 = Math.max(...f.rooms.map(r => r.y + r.h)); return [['N', y0 - S.y], ['S', S.y + S.h - y1], ['W', x0 - S.x], ['E', S.x + S.w - x1]].reduce((s, [k, v]) => s + (v > 0 && trueFace(k, north) === 'S' ? 16 + v / 400 : 0), 0); }
const keyOf = i => i.id.replace(/-\d+$/, '') + '|' + i.title, fresh = (rv, base) => rv.items.filter(i => i.level !== 'tip' && !base.seen.has(keyOf(i)));

/* ---------- 위층 만들기 ---------- */
function newFloor(floors, low) { const n = floors.length + 1; return { id: uid('f'), name: floorName(n), height: Math.min(low.height, 2900), ceiling: Math.min(low.ceiling, 2400), rooms: [], openings: [] }; }
/** 배치 계산 결과 → 층(문·창까지). 못 달면 null */
function buildFloor(p, floors, lay) {
  const sys = p.house.system, low = floors.at(-1), f = newFloor(floors, low), all = [...floors, f], id = {};
  for (const r of lay.rooms) { const q = { id: id[r.key] = uid('r'), name: '', type: r.type, x: r.x, y: r.y, w: r.w, h: r.h }; f.rooms.push(q); q.name = newName(all, r.name); }
  const S = findRoom(f, id.st); for (const [a, b, k] of lay.links) if (!join(f, sys, id[a], id[b], k, S)) return null;
  for (const r of f.rooms) if (['bed', 'living', 'study', 'bath'].includes(r.type)) { if (!windows(f, sys, r.id, p.site.north) && r.type !== 'bath') return null; }
  extras(f, sys, p.site.north); return lighten(f, sys, p.site.north, true) ? f : null;
}
/** 복도 끝과 계단에 작은 창 하나씩 */
function extras(f, sys, north) { for (const r of f.rooms.filter(r => r.type === 'hall' || r.type === 'stairs')) { const w = wallsOf(f, sys).filter(w => w.ext && w.rooms.includes(r.id) && w.len >= 900).sort((a, b) => SUN[trueFace(b.face, north)] - SUN[trueFace(a.face, north)])[0]; if (w) put(f, w, { ...preset('project'), w: 600, h: 900, sill: Math.min(1300, f.ceiling - 1000) }); } }
const NAME = { entry: ['hall', '복도'], kitchen: ['living', '가족실'], living: ['living', '가족실'], utility: ['storage', '창고'], boiler: ['storage', '창고'], master: ['bed', '큰 침실'] };
/** 아래층 배치를 그대로 올린다. only=남길 방 id 들(없으면 전부) */
function copyFloor(p, floors, only) {
  const sys = p.house.system, low = floors.at(-1), f = newFloor(floors, low), all = [...floors, f], id = new Map();
  for (const r of low.rooms) { if (r.type === 'void' || (only && !only.has(r.id))) continue; const base = r.name.replace(/ \d+$/, ''), wasUp = floors.length > 1, [type, name] = wasUp ? [r.type === 'master' ? 'bed' : r.type, base] : NAME[r.type] || [r.type, ROOM_TYPES[r.type].label], q = { ...r, id: uid('r'), type, name: '' }; f.rooms.push(q); q.name = newName(all, name); id.set(r.id, q.id); }
  const W0 = wallsOf(low, sys), W1 = wallsOf(f, sys); for (const o of low.openings) { const was = segOf(W0, o), now = segOf(W1, o); if (o.style === '현관문' || !was || !now || (o.kind === 'window') !== now.ext || (o.kind !== 'window' && was.ext)) continue; const q = { ...o, id: uid('o') }; if (o.kind === 'window') { q.sill = Math.max(o.sill, 900); q.h = Math.min(o.h, f.ceiling - q.sill - 100); } if (cOf(q) - q.w / 2 < now.a || cOf(q) + q.w / 2 > now.b) continue; f.openings.push(q); }
  for (const r of f.rooms) if (['bed', 'living', 'study', 'bath'].includes(r.type) && !f.openings.some(o => o.kind === 'window' && segOf(W1, o)?.rooms.includes(r.id))) windows(f, sys, r.id, p.site.north);
  return lighten(f, sys, p.site.north, true) ? f : null;
}
/** 아래층(2층 이상) 방 가운데 일부만 남기는 조합 */
function subsets(p, floors, d, kind, max) {
  const F = d.floors.at(-1), full = areaOf(F.rooms), must = F.rooms.filter(r => r.type === 'stairs' || isLift(r)), rest = F.rooms.filter(r => !must.includes(r) && r.type !== 'void'), out = []; if (rest.length > 13 || !must.length) return out;
  const g = new Map(F.rooms.map(r => [r.id, []])); F.walls.forEach(w => { if (!w.ext && w.openings.some(o => o.kind !== 'window')) { g.get(w.rooms[0]).push(w.rooms[1]); g.get(w.rooms[1]).push(w.rooms[0]); } });
  for (let m = 1; m < 1 << rest.length; m++) {
    const on = rest.filter((_, i) => m >> i & 1), beds = on.filter(r => SLEEP.includes(r.type)).length, baths = on.filter(r => r.type === 'bath').length; if (!beds || !baths || (kind === 'room' && (beds > 1 || baths > 1 || on.some(r => r.type === 'living')))) continue;
    const a = areaOf([...must, ...on]), part = a / full; if (kind === 'half' ? part < .34 || part > .72 : a < 20 || a > 48 || part > .85) continue; if (a > max) continue;
    const keep = new Set([...must, ...on].map(r => r.id)), seen = new Set([must[0].id]), q = [must[0].id]; while (q.length) for (const n of g.get(q.pop())) if (keep.has(n) && !seen.has(n)) { seen.add(n); q.push(n); } if (seen.size < keep.size) continue;
    const box = [...must, ...on], corners = wallsOf({ rooms: box }, p.house.system).filter(w => w.ext).length; out.push({ keep, score: (kind === 'half' ? -Math.abs(part - .5) * 40 : -Math.abs(a - 32) * .8) - Math.max(0, corners - 6) * (kind === 'half' ? 3 : 1.2) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 24);
}

/* ---------- 땅과 법 ---------- */
/** 집이 커져서 대지를 벗어나면 자리를 다시 잡는다 → pos | null */
function settle(p, d) {
  const fits = pos => houseInside(p, d, pos) && edgeGaps(p, d, pos).every(g => { const rt = roadNeeds(p.site).find(r => r.edge === g.index)?.retreat || 0; return g.wall.d >= 500 + rt && g.eave.d >= 500 + rt; }); if (fits(p.house.pos)) return p.house.pos;
  return autoPlace(p, d, { sun: true, cars: 1 }) || autoPlace(p, d);
}
const lawFails = (p, d) => checkRules(p, d).filter(r => r.status === 'fail');
/** 뼈대 어림. 안벽에 합판을 대야만 서면 shear */
export function frameCheck(p, d) {
  const run = on => checkStructure({ ...p, ext: { ...p.ext, engineering: { ...(p.ext?.engineering || {}), st: { ...(p.ext?.engineering?.st || {}), innerShear: on } } } }, d).filter(r => r.status === 'fail').map(r => r.title);
  const now = run(!!p.ext?.engineering?.st?.innerShear); if (!now.length) return { shear: false, bad: [] }; const on = run(true); return on.length < now.length ? { shear: true, bad: [...new Set(on)] } : { shear: false, bad: [...new Set(now)] };
}
const KIND = { wide: ['아래층만큼 넓게', '계단과 복도 둘레로 방을 다 채워'], half: ['절반만', '한쪽에만 올리고 나머지는 아래층 지붕으로 둬'], room: ['방 하나와 욕실', '제일 작게. 손님방이나 아이 방으로 좋아'] };

/** 지금 집의 맨 위층에 계단을 놓을 수 있는 자리들. 이미 있으면 그대로 */
function bases(p, d, why) {
  const top = p.house.floors.at(-1), F = d.floors.at(-1), have = top.rooms.filter(r => r.type === 'stairs'), base = { warn: new Set(d.warnings.map(w => w.msg)), seen: new Set(reviewPlan(p, d).items.map(keyOf)), loops: F.loops.length };
  if (have.length) return { base, list: have.map(S => { const sp = stairSpec(S, innerRect(S, F), F.height); if (sp.tread < 230) why.push(`${top.name} 계단이 가팔라. 폭 2.1m, 길이 3.6m로 키우면 올릴 수 있어.`); return sp.tread < 230 ? null : { floors: p.house.floors, S, cost: 0, changed: [], from: '', how: 'have' }; }).filter(Boolean) };
  const L = limits(p.site), site = effectiveSite(p.site), list = []; let tight = 0;
  for (const s of stairSpots(top, p.house.system, p.site.climate)) { if (list.length >= 10) break; if (list.filter(v => v.how === s.how).length >= 6) continue; const v = placeStair(p, s, base); if (!v) continue; const q = { ...p, house: { ...p.house, floors: v.floors } }, e = derive(q); if (s.how === 'attach' && (coverageArea(e) > site * L.bcr / 100 || !settle(q, e))) { tight++; continue; } list.push(v); }
  if (!list.length) why.push(tight ? '집 바깥에 계단실을 붙이면 건폐율이나 땅 경계에 걸려. 집을 옮기거나 1층을 조금 줄여.' : '계단(폭 2.1m, 길이 3.6m)을 놓을 자리가 없어. 거실이나 침실 한쪽을 폭 5.1m, 길이 3.6m보다 크게 키우거나, 거실·복도에 닿는 바깥벽을 비워 둬.');
  return { base, list };
}

/** 집이 여럿이거나 가게가 있는 건물: 방을 새로 짜지 않고 있는 층을 그대로 되풀이한다. 계단·배관·벽이 한 줄로 선다. at=새 층이 들어가는 자리 */
function raiseBuilding(p, d, to) {
  const F = p.house.floors, n = F.length, why = [], plans = [], i = typicalFloor(F), U = USES[useId(p)], before = new Set(lawFails(p, d).map(r => r.id)), warn = new Set(d.warnings.map(w => w.msg));
  if (i < 0) { why.push(`${n > 1 ? '위층' : F[0].name}에 계단이 없어서 똑같은 층을 못 올려. 계단부터 놓아.`); return { plans, why, from: n, to }; }
  const seen = new Set(), picks = [i, n - 1, ...F.keys()].filter(k => (n === 1 || k > 0) && F[k].rooms.some(r => r.type === 'stairs') && !seen.has(layoutKey(F[k])) && seen.add(layoutKey(F[k]))).slice(0, 3), own = unitsOf(d);
  for (const k of picks) {
    let floors = F; for (let c = n; c < to; c++) floors = repeatFloor(floors, k); const q = { ...p, house: { ...p.house, floors: clone(floors) } }, e = derive(q); if (e.warnings.some(w => !warn.has(w.msg) && !/대지/.test(w.msg))) continue; const pos = settle(q, e); if (pos) q.house.pos = { ...pos };
    const E = derive(q), law = lawFails(q, E).filter(r => !before.has(r.id) && r.id !== 'selfbuild'), over = overUse(q, E); if (over && !overUse(p, d) && !law.some(r => /층수|종류|세대|가구/.test(r.title))) law.push({ id: 'use', title: '건물 종류', value: `집으로 쓰는 층 ${unitSummary(unitsOf(E)).homeFloors}개`, limit: `${U.name} ${U.homeFloors}개 층까지` }); if (!pos) law.push({ id: 'fit', title: '땅 안에 놓기', value: '자리가 안 나와', limit: '땅 경계 안' });
    const fr = frameCheck(q, E), here = onFloor(own, k), what = [here.homes.length && `집 ${here.homes.length}채`, here.shops.length && `가게 ${here.shops.length}칸`].filter(Boolean).join(', '), rooms = E.floors[k + 1].rooms.filter(r => !['stairs', 'hall', 'lift', 'core'].includes(r.type)).map(r => r.name);
    plans.push({ id: k === i ? 'same' : 'same' + k, name: `${F[k].name}을 그대로 한 번 더`.replace('한 번 더', to - n > 1 ? `${to - n}번 더` : '한 번 더'), desc: `${F[k].name}과 똑같은 층${what ? `(${what})` : ''}을 바로 위에 끼워. 계단과 배관이 한 줄로 이어져`, floors: q.house.floors, pos: q.house.pos, moved: pos0(p, q), area: E.areas.gross - d.areas.gross, stairFrom: '있던 계단 그대로 이어 올려', stair: 'have', changed: [], rooms, warns: [], law, shear: fr.shear, bad: fr.bad, project: q, d: E, at: k + 1 });
  }
  if (!plans.length) why.push('층을 그대로 올리면 문이나 창이 벽에서 벗어나. 위층 평면부터 고쳐.'); else if (plans.length < 3) why.push('여러 집 건물은 있는 층을 똑같이 되풀이하는 안만 내. 다른 모양은 올린 뒤에 고쳐.'); return { plans, why, from: n, to };
}

/**
 * 위층 안. target=올리고 싶은 층수(기본은 지금+1). 둘째로 올리는 층부터는 먼저 올린 층과 같은 배치라 계단·벽·배관이 한 줄로 선다
 * → {plans:[{id, name, desc, floors, pos, area, stairFrom, changed, warns, law, shear, bad, project, d}], why:[글], from, to}
 */
export function raisePlans(project, { target } = {}) {
  const p = project, d = derive(p), n = p.house.floors.length, to = Math.min(MAX_FLOORS, Math.max(n + 1, target || n + 1)), why = [], plans = [], sys = p.house.system, done = () => ({ plans, why, from: n, to });
  if (n >= MAX_FLOORS) { why.push(`이 앱은 ${MAX_FLOORS}층까지야. 더 높으면 처음부터 건축사와 구조기술사가 설계해야 해.`); return done(); }
  const top = p.house.floors.at(-1); if (!top.rooms.length) { why.push(`${top.name}이 비었어. 방부터 놓고 올려.`); return done(); }
  if (isComplex(p)) return raiseBuilding(p, d, to);
  if (!top.rooms.some(r => r.type === 'stairs') && d.floors.at(-1).area < 12) { why.push('집이 너무 작아서 계단을 놓으면 방이 안 남아.'); return done(); }
  const { base, list } = bases(p, d, why); if (!list.length) return done();
  const L = limits(p.site), site = effectiveSite(p.site), sunOf = f => SUN[trueFace(f, p.site.north)], before = new Set(lawFails(p, d).map(r => r.id)), more = to - n, weak = frameCheck(p, d).bad;
  for (const kind of ['wide', 'half', 'room']) {
    const pool = [], seenLay = new Set(), last = plans.at(-1), max = last ? last.d.floors[n].area * .84 : Infinity;
    for (const b of list) {
      const q = { ...p, house: { ...p.house, floors: b.floors } }, e = derive(q), low = b.floors.at(-1), room = (site * L.far / 100 - e.areas.gross) / more, lifts = low.rooms.filter(isLift);
      if (n > 1) { if (kind === 'wide') pool.push({ b, copy: null, s: 160 }); else for (const v of subsets(q, b.floors, e, kind, max)) pool.push({ b, copy: v.keep, s: 20 + v.score }); }
      const lays = layouts({ S: b.S, low: low.rooms, f: e.floors.at(-1), sys, climate: p.site.climate, kind, fi: n, cap: room > 18 ? room : Infinity, max, lifts, sunOf });
      for (const lay of lays.slice(0, 24)) pool.push({ b, lay, s: lay.score - b.cost });
    }
    pool.sort((a, b) => b.s - a.s); let best = null, tries = 0;
    for (const c of pool) {
      if (tries >= 46 || (best && c.s < best.rank - 14)) break; const sig = JSON.stringify([c.b.S.x, c.b.S.y, c.lay?.rooms.map(r => [r.type, r.x, r.y, r.w, r.h]), c.copy && [...c.copy]]); if (seenLay.has(sig)) continue; seenLay.add(sig); tries++;
      let floors = c.b.floors; for (let i = 0; i < more; i++) { const f = i || !c.lay ? copyFloor(p, floors, i ? null : c.copy) : buildFloor(p, floors, c.lay); if (!f) { floors = null; break; } floors = [...floors, f]; } if (!floors) continue;
      const q = { ...p, house: { ...p.house, floors: clone(floors) } }, e = derive(q); if (e.warnings.some(w => !base.warn.has(w.msg) && !/대지/.test(w.msg)) || e.floors.slice(n).some(f => f.loops.length !== 1)) continue;
      const rv = reviewPlan(q, e); if (fresh(rv, base).length) continue; const pos = settle(q, e); if (!pos) continue; q.house.pos = { ...pos }; const E = derive(q), law = lawFails(q, E).filter(r => !before.has(r.id)), fr = frameCheck(q, E), rank = c.s - law.length * 12 - fr.bad.filter(t => !weak.includes(t)).length * 7 - (fr.shear ? 2 : 0) - rv.items.filter(i => i.floor >= n && i.level === 'tip').length * .6;
      if (!best || rank > best.rank) best = { rank, c, q, E, law, rv, fr };
    }
    if (!best) continue; const { c, q, E, law, rv, fr } = best, up = E.floors[n], part = up.area / E.floors[n - 1].area;
    const rooms = up.rooms.filter(r => !['stairs', 'hall', 'lift'].includes(r.type)).map(r => r.name), name = kind === 'wide' && part < .82 ? '올릴 수 있는 만큼 넓게' : kind === 'half' && part > .63 ? '조금 작게' : KIND[kind][0];
    plans.push({ id: kind, name, desc: kind === 'wide' && part < .82 ? `계단에서 이어지는 네모난 자리를 다 채워. 아래층 넓이의 ${Math.round(part * 100)}%쯤이야` : KIND[kind][1], floors: q.house.floors, pos: q.house.pos, moved: pos0(p, q), area: E.areas.gross - d.areas.gross, stairFrom: stairText(c.b), stair: c.b.how, changed: c.b.changed, rooms, warns: rv.items.filter(i => i.floor >= n - 1 && i.level === 'tip').map(i => i.title), law: law.filter(r => r.id !== 'selfbuild'), shear: fr.shear, bad: fr.bad, project: q, d: E });
  }
  if (!plans.length) why.push('계단 자리는 있는데 위층에 방·복도·욕실이 제대로 안 들어가. 아래층을 가로세로 5.4m보다 크게 키우거나 계단을 집 가운데 쪽으로 옮겨.'); else if (plans.length < 3) why.push('집이 작거나 계단 자리가 한쪽이라 서로 다른 안이 덜 나왔어.');
  return done();
}
const pos0 = (p, q) => p.house.pos.x !== q.house.pos.x || p.house.pos.y !== q.house.pos.y;
const stairText = b => ({ have: '있던 계단 그대로 이어 올려', attach: `${b.from} 바깥쪽에 계단실을 새로 붙여`, carve: `${b.from} 한쪽을 떼어 계단을 놓아`, swap: `${b.from} 자리를 계단으로 바꿔` })[b.how];

/** 높은 집에서 미리 알 것. 앱이 조문을 확인한 것만 말한다 → [{kind, text}] */
export function highNotes(project, d, floorCap) {
  const n = d.floors.length, out = [], sys = project.house.system, cap = floorCap?.(project.site.zone); if (cap && n > cap) out.push({ kind: 'bad', text: `${project.site.zone}은 ${cap}층 이하만 돼(국토계획법 시행령 별표). ${n}층은 허가가 안 나와.` }); if (n < 3) return out;
  const fire = checkRules(project, d).find(r => r.id === 'fire'); if (fire) out.push({ kind: 'warn', text: `3층부터는 외벽 마감과 단열재를 불에 잘 안 타는 걸로 써야 해(${fire.law.split(',')[0]}).` });
  out.push({ kind: 'warn', text: sys === '철근콘크리트' ? '기둥·벽·바닥 두께와 철근은 구조기술사 계산으로 정해야 해.' : `${sys} ${n}층은 이 앱의 구조 어림이 약해. 구조기술사 계산을 먼저 받고, 안 되면 철근콘크리트로 바꿔.` }, { kind: n >= 5 && sys !== '철근콘크리트' ? 'warn' : 'info', text: n >= 5 ? '5층부터는 계단이 피난계단이어야 해. 내화구조이고 5층이 200㎡ 이하면 빠져(건축법 시행령 제35조). 법규 화면에서 확인해.' : '방에서 계단까지 걷는 길은 30m 안이어야 해(건축법 시행령 제34조). 건축사에게 확인받아.' });
  return out;
}
