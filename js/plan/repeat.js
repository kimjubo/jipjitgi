// 여러 집 건물의 층과 칸: 기준층 복제·빼기, 층 배치 맞추기, 가게 나누기·합치기. 순수 함수(DOM 없음). 받은 floors 는 고치지 않는다.
import { wallsOf, unionRects, derive, MAX_FLOORS } from '../core/model.js';
import { unitsOf, unitSummary, pilotiOf } from '../core/units.js';
import { USES, useId } from '../data/uses.js';
import { clone, findRoom, sideOf, slotOn, makeOpening, autoWindow, OPENINGS } from './geom.js';
const ENTRY = /^(현관문|유리문)$/, mid = o => o.dir === 'h' ? o.x : o.y, line = o => o.dir === 'h' ? o.y : o.x;
/** 배치가 같은 층인지 보는 열쇠(방 종류와 자리) */
export const layoutKey = f => f.rooms.map(r => [r.type, r.x, r.y, r.w, r.h].join()).sort().join('|');
/** 층마다 쌓인 집·가게. d 의 층 i → {homes, shops, common} (여러 층을 쓰는 집도 센다) */
export const onFloor = (units, i) => { const of = k => units.filter(u => u.kind === k && u.floors.includes(i)); return { homes: of('home'), shops: of('shop'), common: of('common').length > 0 }; };
/** 공용 계단이 있는 건물인가 */
export const hasCore = floors => floors.some(f => f.rooms.some(r => r.type === 'core'));
/** 그대로 겹쳐 올려도 되는 기준층 index. 2층부터 가장 많이 나온 배치, 비기면 낮은 배치, 그 배치의 가장 높은 층. 계단이 없으면 -1 */
export function typicalFloor(floors) {
  const from = floors.length > 1 ? 1 : 0, n = new Map(); floors.forEach((f, i) => { if (i >= from) { const k = layoutKey(f); n.set(k, (n.get(k) || 0) + 1); } });
  let best = -1; floors.forEach((f, i) => { if (i < from || !f.rooms.some(r => r.type === 'stairs')) return; const a = n.get(layoutKey(f)), b = best < 0 ? 0 : n.get(layoutKey(floors[best])); if (a > b || (a === b && layoutKey(f) === layoutKey(floors[best]))) best = i; }); return best;
}
const rename = floors => { floors.forEach((f, i) => { if (/^\d+층$/.test(f.name)) f.name = `${i + 1}층`; }); return floors; };
/** 층 i 와 똑같은 층. id 만 새로 짓는다. ground=1층을 위로 올릴 때(바깥 현관문을 빼고 창턱을 올린다) */
function copyOf(floors, i, src = floors[i]) {
  const used = new Set(floors.flatMap(f => [f.id, ...f.rooms.map(r => r.id), ...f.openings.map(o => o.id)])); let n = floors.length + 1; while (used.has('f' + n) || [...used].some(u => String(u).startsWith(`f${n}r`) || String(u).startsWith(`f${n}x`))) n++;
  const c = clone(src), strip = id => String(id).replace(/^(f\d+x?)+(?=[a-z])/, ''), take = id => { let v = `f${n}${strip(id)}`, k = 2; while (used.has(v)) v = `f${n}${strip(id)}x${k++}`; used.add(v); return v; };
  c.id = 'f' + n; c.rooms.forEach(r => { r.id = take(r.id); }); c.openings.forEach(o => { o.id = take(o.id); }); return c;
}
/** 층 i 위에 똑같은 층을 하나 끼운다 */
export function repeatFloor(floors, i) { const c = copyOf(floors, i), out = clone(floors); out.splice(i + 1, 0, c); return rename(out); }
/** 층 하나를 뺀다 */
export function dropFloor(floors, i) { const out = clone(floors); if (out.length > 1) out.splice(i, 1); return rename(out); }
/** 층 a 를 층 b 와 똑같이 */
export function matchFloor(floors, a, b) { const c = copyOf(floors, b), out = clone(floors), was = out[a]; out[a] = { ...c, id: was.id, name: was.name, ...(a === 0 ? { height: was.height, ceiling: was.ceiling } : {}) }; return out; }
/** 기준층만 더하고 빼서 n 층으로 → floors | null */
export function toFloors(floors, n) {
  let out = clone(floors); if (n < 2 || n > MAX_FLOORS) return n === floors.length ? out : null;
  while (out.length < n) { const i = typicalFloor(out); if (i < 0) return null; out = repeatFloor(out, i); }
  while (out.length > n) { let i = typicalFloor(out); if (i < 1) i = out.length - 1; out = dropFloor(out, i); } return out;
}
/** 종류의 층수·집 수 한도를 넘으면 까닭, 아니면 '' */
export function overUse(p, d = derive(p), units = unitsOf(d)) {
  const U = USES[useId(p)], s = unitSummary(units); if (U.homeFloors && s.homeFloors > U.homeFloors) return `${U.name}은 집으로 쓰는 층이 ${U.homeFloors}층까지야`.replace(/^(.*[^가-힣)]?)은/, (_, w) => word(w));
  if (s.homes.length > U.homes[1]) return `${word(U.name)} ${U.homes[1]}집까지야`; return '';
}
const word = w => { const c = w.replace(/\(.*\)$/, '').slice(-1).charCodeAt(0) - 0xac00; return w + (c >= 0 && c % 28 ? '은' : '는'); };
export const isPiloti = d => pilotiOf(d, unionRects).area > 15;

/* ---------- 가게 칸 ---------- */
const preset = k => OPENINGS.find(o => o.key === k), glassDoor = { ...preset('front'), style: '유리문', w: 1200 };
const extWalls = (f, sys, id) => wallsOf(f, sys).filter(w => w.ext && w.rooms.includes(id));
const entered = (f, r) => f.openings.some(o => o.kind === 'door' && ENTRY.test(o.style) && sideOf(r, o));
/** 칸에 손님 들어올 문과 창을 단다. hint=원래 가게 문이 있던 쪽 */
function front(f, sys, r, faces) {
  if (!entered(f, r)) { const ws = extWalls(f, sys, r.id).filter(w => w.len >= 1500).sort((a, b) => faces.includes(b.face) - faces.includes(a.face) || b.len - a.len); let ok = false;
    for (const w of ws) { const c = slotOn(w, glassDoor.w, (w.a + w.b) / 2, f.openings); if (c !== null) { f.openings.push(makeOpening(glassDoor, w, c)); ok = true; break; } const win = f.openings.find(o => o.kind === 'window' && sideOf(r, o) && Math.abs(line(o) - w.at) < 60 && o.w >= 2000); if (win) { win.w -= 1400; const at = slotOn(w, glassDoor.w, mid(win), f.openings); if (at !== null) { f.openings.push(makeOpening(glassDoor, w, at)); ok = true; break; } win.w += 1400; } }
    if (!ok) { const core = wallsOf(f, sys).find(w => !w.ext && w.rooms.includes(r.id) && w.len >= 1500 && w.rooms.some(id => findRoom(f, id)?.type === 'core')); const c = core && slotOn(core, 1000, (core.a + core.b) / 2, f.openings); if (c == null || !core) return false; f.openings.push(makeOpening({ ...glassDoor, w: 1000 }, core, c)); } }
  if (!f.openings.some(o => o.kind === 'window' && sideOf(r, o))) { const w = autoWindow(f, r.id, sys, r.w * r.h / 1e6 * .1); if (w) f.openings.push(w); } return true;
}
const SHOP = ['shop', 'office'];
const nameShop = (floors, base) => { const has = new Set(floors.flatMap(f => f.rooms.map(r => r.name))); let n = 2; while (has.has(`${base} ${n}`)) n++; return `${base} ${n}`; };
/** 가게 하나를 둘로 나눈다 → {floors, room, floor, note} | null. fi·id 를 안 주면 제일 큰 칸부터 */
export function splitShop(floors, sys, fi, id) {
  const all = floors.flatMap((f, i) => f.rooms.filter(r => SHOP.includes(r.type) && (fi == null || i === fi) && (!id || r.id === id)).map(r => ({ i, r }))).sort((a, b) => b.r.w * b.r.h - a.r.w * a.r.h);
  for (const { i, r } of all) for (const v of r.w >= r.h ? [true, false] : [false, true]) for (const k of [.5, .4, .6]) {
    const L = v ? r.w : r.h, cut = Math.round(L * k / 100) * 100; if (Math.min(cut, L - cut) < 2700 || Math.min(r.w, r.h) < 2700) continue;
    const out = clone(floors), f = out[i], a = findRoom(f, r.id), b = { ...a, id: freshId(out, r.id), name: nameShop(out, a.name.replace(/ \d+$/, '')) }, at = (v ? r.x : r.y) + cut, doors = f.openings.filter(o => o.kind === 'door' && ENTRY.test(o.style) && sideOf(r, o)), faces = doors.map(o => sideOf(r, o));
    if (v) { a.w = cut; b.x = at; b.w = r.w - cut; } else { a.h = cut; b.y = at; b.h = r.h - cut; }
    for (const o of [...f.openings]) { if (!sideOf(r, o) || (o.dir === 'h') !== v || Math.abs(mid(o) - at) >= o.w / 2 + 200) continue; if (o.kind !== 'window') { const c = mid(o) < at ? at - 200 - o.w / 2 : at + 200 + o.w / 2; if (v) o.x = c; else o.y = c; continue; } const lo = mid(o) - o.w / 2, hi = mid(o) + o.w / 2, L1 = at - 200 - lo, L2 = hi - at - 200; f.openings = f.openings.filter(q => q !== o); for (const [s, w] of [[lo, L1], [at + 200, L2]]) if (w >= 600) f.openings.push({ ...o, id: freshId(out, o.id), w, ...(v ? { x: s + w / 2 } : { y: s + w / 2 }) }); }
    f.rooms.push(b); if (!front(f, sys, a, faces) || !front(f, sys, b, faces)) continue; if (!clean(f, sys)) continue;
    return { floors: out, floor: i, room: b.id, note: `${a.name} 칸을 둘로 나눴어${f.rooms.some(q => q.type === 'bath') ? '. 화장실은 한쪽에만 이어져' : ''}` };
  } return null;
}
const freshId = (floors, id) => { const used = new Set(floors.flatMap(f => [...f.rooms, ...f.openings].map(v => v.id))); let n = 2; while (used.has(`${id}s${n}`)) n++; return `${id}s${n}`; };
/** 모든 문·창이 벽에 얹혀 있고 겹치지 않나 */
function clean(f, sys) { const W = wallsOf(f, sys); return f.openings.every(o => { const w = W.find(w => w.dir === o.dir && Math.abs(w.at - line(o)) < 60 && mid(o) - o.w / 2 >= w.a - 1 && mid(o) + o.w / 2 <= w.b + 1); return w && f.openings.every(q => q === o || q.dir !== o.dir || Math.abs(line(q) - line(o)) > 60 || Math.abs(mid(q) - mid(o)) >= (q.w + o.w) / 2 - 1); }); }
/** 붙어 있는 가게 둘을 튼다 → {floors, note} | null */
export function joinShops(floors, sys, units) {
  const shopOf = id => units.find(u => u.kind === 'shop' && u.rooms.some(r => r.id === id));
  for (const [i, f0] of floors.entries()) for (const w of wallsOf(f0, sys)) { if (w.ext || w.len < 2000) continue; const [a, b] = w.rooms.map(id => findRoom(f0, id)); if (!SHOP.includes(a?.type) || !SHOP.includes(b?.type) || !shopOf(a.id) || shopOf(a.id) === shopOf(b.id)) continue;
    const out = clone(floors), W = Math.min(3600, w.len - 400), c = slotOn(w, W, (w.a + w.b) / 2, out[i].openings); if (c === null) continue; out[i].openings.push({ ...makeOpening({ ...preset('open'), h: f0.ceiling }, w, c), id: freshId(out, 'jo') }); return { floors: out, floor: i, note: `${a.name}와 ${b.name} 사이를 텄어`.replace(/([가-힣0-9])와 /, (_, x) => x + (/[가-힣]/.test(x) && (x.charCodeAt(0) - 0xac00) % 28 ? '과 ' : '와 ')) }; }
  return null;
}
/** 지금 집·가게 구성으로 그 종류가 될 수 있나. 되면 '', 아니면 까닭 */
export function useGap(units, use) {
  const U = USES[use], s = unitSummary(units), h = s.homes.length, n = s.shops.length, nm = word(U.name); if (use === 'house') return h === 1 && !n ? '' : `단독주택은 집 하나에 가게가 없어야 해. 지금은 집 ${h}채, 가게 ${n}칸이야`;
  if (h < U.homes[0]) return `${nm} 집이 ${U.homes[0]}채는 있어야 해. 지금은 ${h}채야`; if (h > U.homes[1]) return U.homes[1] ? `${nm} 집이 ${U.homes[1]}채까지야. 지금은 ${h}채야` : `${nm} 집이 없는 건물이야. 지금은 집이 ${h}채야`; if (n < U.shops[0]) return `${nm} 가게가 있어야 해`; if (n > U.shops[1]) return `${nm} 가게가 없는 건물이야. 지금은 가게가 ${n}칸이야`;
  return U.homeFloors && s.homeFloors > U.homeFloors ? `${nm} 집으로 쓰는 층이 ${U.homeFloors}층까지야. 지금은 ${s.homeFloors}개 층이야` : '';
}
