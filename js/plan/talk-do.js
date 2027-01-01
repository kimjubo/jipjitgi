// 말로 고치기의 손. 명령 하나마다 여러 방법을 만들어 보고, 도면이 온전하고 제일 덜 흐트러지는 것을 고른다. 순수 함수(DOM 없음).
import { derive, wallsOf, unionRects, bboxOf, ROOM_TYPES, uid } from '../core/model.js';
import { innerRect, doorSwing } from '../drawings/plan-parts.js';
import * as G from './geom.js';
import { reviewPlan, links, trueFace, josa } from './advice.js';
import { stretchTo, widenWindows, grossOf, MIN_SHORT } from './stretch.js';
const { clone, clamp, snap, findRoom, overlap, slotOn, makeOpening, OPENINGS } = G;
export const eul = w => josa(w, '을', '를'), iga = w => josa(w, '이', '가'), ro = w => /ㄹ$/.test(w) || (w.charCodeAt(w.length - 1) - 0xac00) % 28 === 8 ? w + '로' : josa(w, '으로', '로');
export const len = v => { const c = Math.round(v / 10); return c >= 100 ? (c / 100).toLocaleString('ko-KR') + 'm' : c + 'cm'; }, m2 = a => (Math.round(a * 10) / 10).toLocaleString('ko-KR') + '㎡';
const KO = { N: '북쪽', S: '남쪽', E: '동쪽', W: '서쪽' }, SIDES = ['E', 'W', 'S', 'N'], OPP = { N: 'S', S: 'N', E: 'W', W: 'E' }, horiz = s => s === 'N' || s === 'S', areaOf = r => r.w * r.h / 1e6, floorsOf = p => p.house.floors, SLEEP = ['bed', 'master'];
/** 실제 방위나 도면 방향 → 도면 면 */
export const faceIn = (p, f) => !f ? '' : f.page || SIDES.find(s => trueFace(s, p.site.north || 0) === f.true);
const lineAt = (r, s) => s === 'E' ? r.x + r.w : s === 'W' ? r.x : s === 'S' ? r.y + r.h : r.y, spanOf = (r, s) => horiz(s) ? [r.x, r.x + r.w] : [r.y, r.y + r.h], faceName = (p, s) => KO[trueFace(s, p.site.north || 0)];
const center = o => o.dir === 'h' ? o.x : o.y, on = (w, o) => o.dir === w.dir && Math.abs((o.dir === 'h' ? o.y : o.x) - w.at) < 60 && center(o) > w.a && center(o) < w.b;

/* ---------- 심판 ---------- */
const state = p => { const d = derive(p), r = reviewPlan(p, d).items; return { p, d, fail: r.filter(i => i.level === 'fail'), warn: r.filter(i => i.level === 'warn'), tip: r.filter(i => i.level === 'tip'), geo: d.warnings.filter(w => !/대지/.test(w.msg)), out: d.warnings.some(w => /대지/.test(w.msg)), loops: d.floors.map(f => f.loops.length), corner: d.footprintLoops.reduce((s, l) => s + l.length, 0) }; };
const base = i => i.id.replace(/-\d+$/, ''), added = (a, b) => b.filter(i => b.filter(q => base(q) === base(i)).length > a.filter(q => base(q) === base(i)).length && !a.some(q => q.title === i.title));
const stairPairs = fs => fs.slice(1).flatMap((f, i) => fs[i].rooms.filter(r => ['stairs', 'lift'].includes(r.type)).flatMap(r => f.rooms.filter(q => ['stairs', 'void', 'lift'].includes(q.type) && overlap(q, r)).map(q => [i, r.id, q.id, q.x - r.x, q.y - r.y, q.w - r.w, q.h - r.h].join())));
/** 고친 집 → {ok, why, cost, notes}. A=고치기 전 상태 */
function judge(A, p, { free = [], big = false, turned = false } = {}) {
  let B = state(p); const did = [];
  for (let n = 0; n < 4; n++) { // 새로 생긴 흠 중 문·창으로 풀리는 것은 바로 고친다
    const f = added(A.fail, B.fail).find(i => i.fix && ['nodoor', 'light', 'front', 'light-vent'].includes(base(i))); if (!f) break; let done = f.fix.run(p);
    const light = base(f) === 'light'; if (!done && light) { const was = JSON.stringify(floorsOf(p)); widenWindows(floorsOf(p), p.house.system, p.site.climate); done = was !== JSON.stringify(floorsOf(p)); } if (!done) break; did.push(light ? '햇빛이 모자라지 않게 창도 손봤어' : `${f.title.replace(/(이|가|에) .*$/, '')}에 문도 달았어`); B = state(p); }
  if (B.out && !A.out) { G.centerOnSite(p); B = state(p); if (!B.out) did.push('땅 밖으로 나가지 않게 집을 가운데로 옮겼어'); }
  const no = why => ({ ok: false, why, B }); if (B.geo.length > A.geo.length) return no(added2(A.geo, B.geo)); if (B.out && !A.out) return no('집이 땅 밖으로 나가'); if (B.loops.some((n, i) => n > (A.loops[i] ?? 1))) return no('집이 두 덩어리로 갈라지거나 가운데가 비어');
  const lost = added(A.fail, B.fail); if (lost.length) return no(`'${lost[0].title}' 문제가 생겨`); if (!turned && stairPairs(floorsOf(A.p)).some(k => !stairPairs(floorsOf(p)).includes(k))) return no('위아래층 계단 자리가 어긋나');
  let shrunk = 0; for (const [i, f] of B.d.floors.entries()) for (const r of f.rooms) { const q = A.d.floors[i]?.rooms.find(v => v.id === r.id); if (turned || !q || q.type !== r.type || (r.w >= q.w && r.h >= q.h)) continue; if (['stairs', 'lift'].includes(r.type)) return no(`${iga(r.name)} 좁아져`); const I = innerRect(r, f), s = Math.min(I.w, I.h), J = innerRect(q, A.d.floors[i]), s0 = Math.min(J.w, J.h), low = Math.min(MIN_SHORT[r.type] || 1200, 9e8);
    if (s < low - 1 && s < s0 - 1) return no(`${r.name} 짧은 쪽이 안쪽으로 ${len(s)}밖에 안 남아`); if (!free.includes(r.id)) shrunk += Math.max(0, q.area - r.area); }
  const nw = added(A.warn, B.warn), nt = added(A.tip, B.tip), grow = B.d.areas.gross - A.d.areas.gross; if (big && nw.some(i => ['bedsize', 'mastersize', 'bathsize', 'kitchen', 'entrysize'].includes(base(i)))) return no(nw.find(i => /size|kitchen/.test(base(i))).title.replace(/\s*\(.*$/, ''));
  return { ok: true, B, did, notes: nw.map(i => i.title), cost: nw.length * 40 + nt.length * 8 + Math.max(0, B.corner - A.corner) * 5 + shrunk + Math.max(0, grow) * 1.5 };
}
const added2 = (a, b) => (b.find(w => !a.some(q => q.msg === w.msg)) || b[0]).msg;
/** cands=[(p)=>글|false|{…}] 를 다 해 보고 제일 나은 것 → {p, info, res} | {why} */
function best(A, cands, opt = {}) {
  let top = null, why = ''; for (const c of cands) { const p = clone(A.p), info = c(p); if (!info) continue; const res = judge(A, p, { ...opt, free: info.free || opt.free }); if (!res.ok) { why ||= res.why; continue; } const cost = res.cost + (info.cost || 0); if (!top || cost < top.cost) top = { p, info, res, cost }; }
  return top || { why };
}

/* ---------- 방 찾기 ---------- */
/** 부르는 말 → {fi, r} | {many:[…]} | {none:글} */
export function findRef(p, q, ctx = {}) {
  const fs = floorsOf(p), every = fs.flatMap((f, fi) => f.rooms.map(r => ({ fi, r }))), home = ctx.unit && ctx.units?.find(u => u.name === ctx.unit), all = home ? every.filter(v => home.rooms.some(r => r.id === v.r.id)) : every, here = ctx.at ?? 0, want = ctx.floor === 'up' ? here + 1 : ctx.floor === 'down' ? here - 1 : ctx.floor;
  if (want !== undefined && !fs[want]) return { none: `${want + 1}층이 없어` }; const pool = want === undefined ? all : all.filter(v => v.fi === want), word = String(q?.word || q?.name || '방');
  if (q?.how === 'sel') { const v = all.find(v => v.r.id === ctx.sel); return v || { none: '방을 먼저 눌러서 골라 놓고 말해' }; }
  const exact = q.id && all.find(v => v.r.id === q.id); const twin = ctx.units && exact && !q.sure && pool.filter(v => v.r.name === exact.r.name).length > 1; if (exact && !twin && (want === undefined || exact.fi === want)) return exact;
  const type = q.type || (exact || (q.id && every.find(v => v.r.id === q.id)))?.r.type || Object.keys(ROOM_TYPES).find(t => ROOM_TYPES[t].label === word), key = s => String(s).replace(/[\s·]/g, ''), named = pool.filter(v => key(v.r.name) === key(word)); if (named.length === 1) return named[0]; if (ctx.units && named.length > 1) { const mine = ctx.units.find(u => u.rooms.some(r => r.id === ctx.sel)), own = mine ? named.filter(v => mine.rooms.some(r => r.id === v.r.id)) : []; return own.length === 1 ? own[0] : { many: [...named].sort((a, b) => (b.fi === here) - (a.fi === here)) }; }
  let L = pool.filter(v => q.how === 'any' ? [...SLEEP, 'study'].includes(v.r.type) : v.r.type === type), lone = r => { const d = derive(p).floors.find(f => f.rooms.some(v => v.id === r.id)), t = links(d).get(r.id).map(l => findRoom(d, l.to)?.type); return t.length && t.every(v => [...SLEEP, 'dress'].includes(v)); };
  if (q.how === 'any' && ctx.sel) { const v = L.find(v => v.r.id === ctx.sel); if (v) return v; }
  if (q.how === 'own') { const o = L.filter(v => lone(v.r)); if (o.length) L = o; } if (q.how === 'guest' || (type === 'bath' && !q.how && L.length > 1)) { const o = L.filter(v => !lone(v.r)); if (o.length) L = o; }
  if (q.how === 'small') L.sort((a, b) => areaOf(a.r) - areaOf(b.r)).splice(1); if (q.n) { const v = L.filter(v => new RegExp(q.n + '$').test(v.r.name)); if (v.length) return v[0]; if (L[q.n - 1]) return L[q.n - 1]; return { none: `${word}${/\d$/.test(word) ? '' : ' ' + q.n}번째가 없어` }; }
  if (!L.length && type === 'master') { const o = pool.filter(v => v.r.type === 'bed').sort((a, b) => areaOf(b.r) - areaOf(a.r))[0]; if (o) return o; } // 안방이 따로 없으면 제일 큰 침실
  if (!L.length) { const like = pool.filter(v => key(v.r.name).includes(key(word))); if (like.length === 1) return like[0]; return { none: `${want === undefined ? '' : fs[want].name + '에 '}${iga(word)} 없어` }; } if (L.length === 1) return L[0];
  const mine = L.filter(v => v.fi === here); if (mine.length === 1 && want === undefined) return mine[0]; return { many: L };
}

/* ---------- 방 크기 ---------- */
/** 한 변을 d 만큼 미는 여러 방법. 물린 벽만 / 한 줄로 이어진 벽 전부 / 위아래층 같이 */
function pushes(fi, id, side, d) {
  const move = (p, i, r, full) => { const f = floorsOf(p)[i], [a, b] = spanOf(r, side), at = lineAt(r, side), run = G.wallRun(f, horiz(side) ? 'h' : 'v', at, a, b, full); if (!run.edges.length) return 0; return Math.abs(G.pushWall(floorsOf(p), i, run, at + (side === 'E' || side === 'S' ? d : -d), p.house.system)); };
  const one = full => p => { const f = floorsOf(p)[fi], r = { ...findRoom(f, id) }; return move(p, fi, r, full) === Math.abs(d) && {}; };
  return [one(false), one(true), p => { if (floorsOf(p).length < 2) return false; const r = { ...findRoom(floorsOf(p)[fi], id) }; let n = 0; for (let i = 0; i < floorsOf(p).length; i++) n += move(p, i, r, true) === Math.abs(d); return n > 1 && {}; }];
}
const MOVE = 500;
export function resize(A, fi, r, c) {
  const p = A.p, size = c.size, dir = c.dir || 1, face = faceIn(p, c.face), am = c.amount, sides = c.toward ? SIDES.filter(s => touches(r, c.toward, s)) : face ? [face] : SIDES.filter(s => !c.axis || (c.axis === 'x') !== horiz(s)); let free = [r.id];
  if (c.toward && !sides.length) return { why: `${josa(r.name, '과', '와')} ${iga(c.toward.name)} 붙어 있지 않아` };
  const grow = (s, d) => pushes(fi, r.id, s, d), both = (s, d) => { const o = OPP[s], h = snap(d / 2); return !h || h === d ? [] : pushes(fi, r.id, s, h).flatMap((f, i) => pushes(fi, r.id, o, d - h).filter((_, j) => j === i).map(g => q => f(q) && g(q) && { cost: 3 })); };
  /** 변마다 얼마나: 길이면 그대로, 넓이면 그 변 길이로 나눈다 */
  const need = s => { const L = horiz(s) ? r.w : r.h, own = horiz(s) ? r.h : r.w; if (!am) return dir * MOVE; if (am.mm) return am.abs && !(am.mm < own && dir > 0 && am.mm <= 2000) ? am.mm - own : dir * am.mm; const goal = am.m2 ? (am.abs ? am.m2 : areaOf(r) + dir * am.m2) : am.pct ? areaOf(r) * (1 + dir * am.pct / 100) : areaOf(r) * (am.k === .5 && dir > 0 ? 1.5 : am.k); return Math.sign(goal * 1e6 / L - own) * Math.ceil(Math.abs(goal * 1e6 / L - own) / 100 - .01) * 100; };
  if (size) { const step = (w, h) => p2 => { let o = {}; for (const [v, S] of [[w - r.w, ['E', 'W']], [h - r.h, ['S', 'N']]]) { if (!v) continue; const f = S[0]; const hit = pushes(fi, r.id, f, v)[0](p2) || pushes(fi, r.id, S[1], v)[0](p2); if (!hit) return false; } return o; }; const t = best(A, [step(size[0], size[1]), step(size[1], size[0])], { free }); return t.p ? tell(A, t, fi, r, c) : t; }
  const want = sides.map(s => [s, need(s)]).filter(v => v[1]); if (!want.length) return { why: '이미 그 크기야' }; if (am?.abs && want.every(v => Math.sign(v[1]) !== dir) && !am.k) { if (!c.any) return { why: `지금이 더 커(${m2(areaOf(r))})` }; }
  let first = ''; for (const k of am?.abs ? [1] : [1, .8, .6, .4, .2]) { const cs = []; for (const [s, d0] of want) { const d = k === 1 ? d0 : Math.sign(d0) * Math.floor(Math.abs(d0) * k / 100) * 100; if (!d) continue; cs.push(...grow(s, d)); if (!face && !c.toward) cs.push(...both(s, d)); }
    const t = best(A, cs, { free }); if (t.p) { const o = tell(A, t, fi, r, c); if (k < 1) o.miss = `${am ? '말한 만큼은' : '더는'} 안 돼. ${first ? `그러면 ${first}.` : '벽이 더 못 가.'}`; return o; } first ||= t.why; if (cs.length && !t.why) first ||= dir < 0 ? `${iga(r.name)} 너무 작아져` : '옆 방이 너무 좁아져'; }
  return { why: first ? `그러면 ${first}` : '벽이 더 못 가' };
}
const touches = (r, q, s) => { const [a, b] = spanOf(r, s), [c, d] = spanOf(q, s); return Math.abs(lineAt(r, s) - lineAt(q, OPP[s])) < 60 && Math.min(b, d) - Math.max(a, c) > 300; };
/** 방 크기가 어떻게 바뀌었나 */
function tell(A, t, fi, r, c) {
  const n = findRoom(floorsOf(t.p)[fi], r.id), w = n.w - r.w, h = n.h - r.h, part = [w && `가로 ${len(r.w)}에서 ${len(n.w)}로`, h && `세로 ${len(r.h)}에서 ${len(n.h)}로`].filter(Boolean).join(', '), up = areaOf(n) >= areaOf(r);
  return { p: t.p, focus: [fi, r.id], done: [`${eul(r.name)} ${part} ${up ? '넓혔어' : '줄였어'} (${m2(areaOf(n))})`, ...side(A, t, [r.id])], notes: t.res.notes };
}
/** 덩달아 바뀐 것: 다른 방, 집 넓이, 저절로 고친 것 */
function side(A, t, skip = [], quiet) {
  const B = t.res.B, less = [], more = []; A.d.floors.forEach((f, i) => f.rooms.forEach(q => { const n = B.d.floors[i]?.rooms.find(v => v.id === q.id); if (!n || skip.includes(q.id) || Math.abs(n.area - q.area) < .05) return; (n.area < q.area ? less : more).push(q.name); })); const g = B.d.areas.gross - A.d.areas.gross, cut = L => L.slice(0, 3).join(', ') + (L.length > 3 ? ` 외 ${L.length - 3}` : '');
  return [less.length && !quiet && `대신 ${iga(cut(less))} 줄었어`, more.length && !quiet && `${iga(cut(more))} 같이 커졌어`, Math.abs(g) > .05 && `집이 ${m2(Math.abs(g))} ${g > 0 ? '커졌어' : '작아졌어'}`, ...(t.res.did || [])].filter(Boolean);
}

/* ---------- 방 추가 ---------- */
const hides = (q, o) => { const h = o.dir === 'h', c = center(o), l = h ? o.y : o.x, e = h ? [q.y, q.y + q.h] : [q.x, q.x + q.w]; return e.some(v => Math.abs(v - l) < 60) && c + o.w / 2 > (h ? q.x : q.y) && c - o.w / 2 < (h ? q.x + q.w : q.y + q.h); };
export function addRoom(A, fi, type, name, { host, face, amount, size, big } = {}) {
  const p0 = A.p, F0 = floorsOf(p0)[fi], sys = p0.house.system, want = size || (amount?.m2 ? (() => { const [a, b] = G.ROOM_SIZE[type] || [2400, 2400], k = Math.sqrt(amount.m2 * 1e6 / (a * b)); return [snap(a * k), snap(b * k)]; })() : (G.ROOM_SIZE[type] || [2400, 2400]).map(v => big ? snap(v * 1.2) : v)), f = faceIn(p0, face), cands = [];
  const nm = P => G.newName(floorsOf(P), name || ROOM_TYPES[type].label), low = floorsOf(p0)[fi - 1], fixed = size || amount;
  /** 새 방에 문과 창을 단다 */
  const finish = (P, id, skipDoor) => { const F = floorsOf(P)[fi], r = findRoom(F, id); if (type !== 'void') { let ok = false; if (host) ok = between(F, sys, host.id, id, type === 'bath' || type === 'dress' ? 800 : 900); if (!ok && !skipDoor) { const o = G.autoDoor(F, id, sys); if (o) F.openings.push(o); } } if (!F.openings.some(o => o.kind === 'window' && G.sideOf(r, o)) && !['hall', 'void', 'stairs', 'dress', 'storage'].includes(type)) { const w = G.autoWindow(F, id, sys, ['bed', 'master', 'study', 'living', 'kitchen'].includes(type) ? areaOf(r) * .13 : undefined); if (w) F.openings.push(w); } return r; };
  if (!F0.rooms.length) cands.push(P => { const id = uid('r'); floorsOf(P)[fi].rooms.push({ id, name: nm(P), type, x: 0, y: 0, w: want[0], h: want[1] }); return { id }; });
  /* 1) 바깥벽에 붙이기 */
  const bb = F0.rooms.length ? bboxOf(F0.rooms) : null, spots = [];
  if (type !== 'stairs' || floorsOf(p0).length === 1) for (const w of bb ? wallsOf(F0, sys).filter(w => w.ext && (!f || w.face === f) && (!host || w.rooms.includes(host.id))) : []) { const own = findRoom(F0, w.rooms.find(Boolean)); if (!host && ['bath', 'dress', 'storage', 'utility', 'boiler', ...SLEEP].includes(own.type) && !(type === 'dress' && own.type === 'master')) continue;
    for (const [W, H] of [want, [want[1], want[0]]]) { const h = w.dir === 'h', L = h ? W : H, D0 = h ? H : W, edge = { N: w.at - bb.y, S: bb.y + bb.h - w.at, W: w.at - bb.x, E: bb.x + bb.w - w.at }[w.face], Ds = [D0, ...(edge > D0 * .75 && edge < D0 * 1.35 && !fixed ? [edge] : [])], Ls = [L, ...(w.len > L * .75 && w.len < L * 1.35 && !fixed ? [w.len] : [])];
      for (const D of Ds) for (const l of Ls) for (const s of new Set([w.a, w.b - l, ...F0.rooms.flatMap(r => h ? [r.x, r.x + r.w - l] : [r.y, r.y + r.h - l])])) { const q = { x: h ? s : w.face === 'W' ? w.at - D : w.at, y: h ? (w.face === 'N' ? w.at - D : w.at) : s, w: h ? l : D, h: h ? D : l }; if (Math.min(s + l, w.b) - Math.max(s, w.a) < 1200 || F0.rooms.some(r => overlap(r, q))) continue; if (low && grossOf([{ rooms: [...low.rooms, q] }]) - grossOf([low]) > .05) continue;
        const shut = F0.openings.filter(o => hides(q, o)); if (shut.some(o => o.kind === 'door' || (o.w > 1000 && o.h > 1000))) continue; const n = bboxOf([bb, q]); spots.push({ q, k: (n.w * n.h - bb.w * bb.h) / 1e6 + shut.length * 4 }); } } }
  spots.sort((a, b) => a.k - b.k).filter((v, i, L) => L.findIndex(u => ['x', 'y', 'w', 'h'].every(k => u.q[k] === v.q[k])) === i).slice(0, 14).forEach(({ q, k }) => cands.push(P => { const F = floorsOf(P)[fi], id = uid('r'); F.openings = F.openings.filter(o => !hides(q, o)); F.rooms.push({ id, name: nm(P), type, ...q }); finish(P, id); return { id, how: '바깥에 붙여서', cost: k * .4 }; }));
  /* 2) 큰 방 한쪽을 떼어 내기 */
  for (const r of F0.rooms) { if (host ? r.id !== host.id : !['living', 'master', 'bed', 'study', 'etc', 'storage', 'dress'].includes(r.type)) continue; if (type === 'stairs' && floorsOf(p0).length > 1) continue;
    for (const s of f ? [f] : SIDES) { const h = horiz(s), L = h ? r.w : r.h, D = h ? r.h : r.w, depth = Math.max(snap(want[0] * want[1] / L), Math.min(...want) - 300, 1200); if (depth > D - 1500 || (L * depth) / (want[0] * want[1]) > 1.7) continue; cands.push(P => { const id = uid('r'), F = floorsOf(P)[fi]; carve(P, fi, r.id, s, depth, { id, name: nm(P), type }); const linked = links(derive(P).floors[fi]).get(id).length > 0; finish(P, id, linked); return { id, how: `${r.name} 한쪽을 떼어`, cost: 6, free: [], F }; }); } }
  const t = best(A, cands, { big: true }); if (!t.p) return { why: t.why ? `그러면 ${t.why}` : '붙일 자리가 없어' }; const r = findRoom(floorsOf(t.p)[fi], t.info.id);
  return { p: t.p, focus: [fi, r.id], done: [`${t.info.how ? t.info.how + ' ' : ''}${eul(r.name)} 넣었어 (${len(r.w)}×${len(r.h)})`, ...side(A, t, [r.id])], notes: t.res.notes };
}
/** 방 한쪽 변에서 depth 만큼 떼어 새 방으로 */
function carve(P, fi, id, s, depth, more) { const F = floorsOf(P)[fi], before = clone(F), r = findRoom(F, id), q = { ...r, ...more }; if (horiz(s)) { q.h = depth; r.h -= depth; if (s === 'N') r.y += depth; else q.y = r.y + r.h; } else { q.w = depth; r.w -= depth; if (s === 'W') r.x += depth; else q.x = r.x + r.w; } F.rooms.push(q); G.refit(before, F, P.house.system);
  const W = wallsOf(F, P.house.system); F.openings = F.openings.filter(o => { // 새 벽이 창 가운데를 지나면 창을 긴 쪽으로 밀고 줄인다
    const w = W.find(w => on(w, o)); if (w && center(o) - o.w / 2 >= w.a - 1 && center(o) + o.w / 2 <= w.b + 1) return true; if (o.kind !== 'window') return true;
    for (const v of W.filter(v => v.ext && v.dir === o.dir && Math.abs((o.dir === 'h' ? o.y : o.x) - v.at) < 60 && v.a < center(o) + o.w / 2 && v.b > center(o) - o.w / 2).sort((a, b) => b.len - a.len)) for (let k = snap(o.w); k >= 600; k -= 100) { const c = slotOn(v, k, center(o), F.openings.filter(z => z !== o)); if (c === null) continue; o.w = k; if (o.dir === 'h') o.x = c; else o.y = c; return true; } return false; }); return q; }
/** 두 방 사이 벽에 문. 이미 이어져 있으면 그대로 true */
function between(F, sys, a, b, w = 900, style = 'hinged', force) {
  const W = wallsOf(F, sys).filter(v => v.rooms.includes(a) && v.rooms.includes(b)).sort((x, y) => y.len - x.len); if (!W.length) return false; if (!force && W.some(v => F.openings.some(o => o.kind !== 'window' && on(v, o)))) return true;
  for (const v of W) for (const k of [w, 800, 700]) { const c = slotOn(v, k, (v.a + v.b) / 2, F.openings); if (c !== null) { const o = makeOpening({ ...OPENINGS.find(q => q.key === style), w: k }, v, c); F.openings.push(o); return o; } } return false;
}

/* ---------- 방 지우기·합치기·나누기·바꾸기 ---------- */
/** 벽에서 떨어지거나 바깥벽이 아니게 된 문·창 정리 */
function prune(F, sys, old) { const W = wallsOf(F, sys), was = wallsOf(old, sys); F.openings = F.openings.filter(o => { const w = W.find(w => on(w, o)); if (!w || center(o) - o.w / 2 < w.a - 1 || center(o) + o.w / 2 > w.b + 1) return false; if (o.kind === 'window') return w.ext; const v = was.find(v => on(v, o)); return !(w.ext && v && !v.ext); });
  const seen = new Set(), pair = o => { const w = W.find(w => on(w, o)); return w.ext ? o.id : w.id; }; F.openings = F.openings.filter(o => o.kind === 'window' || (!seen.has(pair(o)) && seen.add(pair(o)))); }
/** 방 id 를 없애고 s 쪽 이웃들이 그 자리를 먹는다. only=이 방만 */
function absorb(P, fi, id, s, only) {
  const F = floorsOf(P)[fi], old = clone(F), r = findRoom(F, id), [a, b] = spanOf(r, s), N = F.rooms.filter(q => q !== r && touches(r, q, s)); if (!N.length || (only && (N.length > 1 || N[0].id !== only))) return null; if (N.some(q => { const [c, d] = spanOf(q, s); return c < a - 1 || d > b + 1 || q.type === 'stairs'; })) return null; if (N.reduce((t, q) => t + spanOf(q, s)[1] - spanOf(q, s)[0], 0) < b - a - 1) return null;
  for (const q of N) { if (s === 'N') q.h += r.h; if (s === 'W') q.w += r.w; if (s === 'S') { q.h += r.h; q.y = r.y; } if (s === 'E') { q.w += r.w; q.x = r.x; } } F.rooms = F.rooms.filter(q => q !== r); prune(F, P.house.system, old); return N;
}
export function removeRoom(A, fi, r) {
  if (r.type === 'stairs' && floorsOf(A.p).length > 1) return { why: '계단을 없애면 위층에 못 올라가' }; if (r.type === 'lift') return { why: '승강기는 층마다 같이 지워야 해. 도면에서 골라 지워' };
  const c = SIDES.map(s => P => { const N = absorb(P, fi, r.id, s); return N && { how: `자리는 ${iga(N.map(q => q.name).join(', '))} 써`, cost: N.some(q => ['hall', 'bath', 'entry'].includes(q.type)) ? 12 : 0 }; }); c.push(P => { const F = floorsOf(P)[fi]; G.removeRoom(floorsOf(P), fi, r.id); prune(F, P.house.system, floorsOf(A.p)[fi]); return { how: '', cost: 10 }; });
  const t = best(A, c); return t.p ? { p: t.p, focus: [fi, null], done: [`${eul(r.name)} 없앴어${t.info.how ? '. ' + t.info.how : ''}`, ...side(A, t, [], true)], notes: t.res.notes } : { why: t.why ? `그러면 ${t.why}` : '빈 자리를 메울 방법이 없어' };
}
const RANK = ['living', 'master', 'kitchen', 'bed', 'study', 'entry', 'bath'], rank = r => (RANK.indexOf(r.type) + 99) % 99; // 합치면 더 중요한 방의 쓰임이 남는다
export function merge(A, fi, a, b) {
  const main = rank(b) < rank(a) ? b : a;
  const c = [[a, b], [b, a]].flatMap(([keep, go]) => SIDES.map(s => P => absorb(P, fi, go.id, s, keep.id) && { cost: keep === main ? 0 : 60, id: keep.id })), t = best(A, c); if (t.p) { const r = findRoom(floorsOf(t.p)[fi], t.info.id); return { p: t.p, focus: [fi, r.id], done: [`${josa(a.name, '과', '와')} ${eul(b.name)} 합쳐서 ${ro(r.name)} 만들었어 (${m2(areaOf(r))})`, ...side(A, t, [r.id], true)], notes: t.res.notes }; }
  const o = open(A, fi, a, b); return o.p ? { ...o, miss: '네모난 방 하나로는 안 합쳐져서 사이 벽만 텄어' } : { why: t.why ? `그러면 ${t.why}` : o.why };
}
export function open(A, fi, a, b) {
  const F0 = floorsOf(A.p)[fi], sys = A.p.house.system, W = wallsOf(F0, sys).filter(w => w.rooms.includes(a.id) && w.rooms.includes(b.id)).sort((x, y) => y.len - x.len)[0]; if (!W) return { why: `${josa(a.name, '과', '와')} ${iga(b.name)} 붙어 있지 않아` }; if (W.len < 700) return { why: '맞닿은 벽이 너무 짧아' };
  const t = best(A, [300, 700, 1100].map((g, i) => P => { const F = floorsOf(P)[fi], w = Math.max(600, Math.min(W.len - g, 4500)), was = F.openings.filter(o => on(W, o)); if (was.some(o => o.kind === 'open' && o.w >= w - 200)) return false; F.openings = F.openings.filter(o => !was.includes(o) || (o.kind === 'x')); F.openings.push(makeOpening({ ...OPENINGS[4], w }, W, (W.a + W.b) / 2)); return { w, cost: i }; }));
  return t.p ? { p: t.p, focus: [fi, a.id], done: [`${josa(a.name, '과', '와')} ${b.name} 사이 벽을 ${len(t.info.w)} 텄어`, ...side(A, t)], notes: t.res.notes, tip: t.info.w > 2400 ? '넓게 튼 벽 위에는 굵은 보가 들어가. 구조·단열 화면에서 확인해' : '' } : { why: t.why ? `그러면 ${t.why}` : '이미 트여 있어' };
}
export function block(A, fi, a, b) {
  const F0 = floorsOf(A.p)[fi], W = wallsOf(F0, A.p.house.system).filter(w => w.rooms.includes(a.id) && w.rooms.includes(b.id)); if (!W.length) return { why: `${josa(a.name, '과', '와')} ${iga(b.name)} 붙어 있지 않아` }; const has = o => o.kind === 'open' && W.some(w => on(w, o)); if (!F0.openings.some(has)) return { why: '이미 벽으로 막혀 있어' };
  const cut = P => { const F = floorsOf(P)[fi]; F.openings = F.openings.filter(o => !has(o)); return F; }, t = best(A, [P => { cut(P); return { how: '', cost: 6 }; }, P => between(cut(P), P.house.system, a.id, b.id, 900, 'slide', true) && { how: ' 드나드는 미닫이문은 남겼어', cost: 0 }]);
  return t.p ? { p: t.p, focus: [fi, a.id], done: [`${josa(a.name, '과', '와')} ${b.name} 사이를 벽으로 막았어.${t.info.how}`.replace(/\.$/, ''), ...side(A, t)], notes: t.res.notes } : { why: `그러면 ${t.why}` };
}
export function split(A, fi, r) {
  const t = best(A, SIDES.map((s, i) => P => { const id = uid('r'), D = horiz(s) ? r.h : r.w, type = r.type === 'master' ? 'bed' : r.type; carve(P, fi, r.id, s, snap(D / 2), { id, type, name: G.newName(floorsOf(P), ROOM_TYPES[type].label) }); const F = floorsOf(P)[fi]; if (!links(derive(P).floors[fi]).get(id).length) { const o = G.autoDoor(F, id, P.house.system); if (o) F.openings.push(o); } return { id, cost: i % 2 + Math.abs(r.w - r.h) / 1e3 * ((r.w > r.h) === horiz(s) ? 5 : 0), free: [r.id] }; }), { big: true });
  if (!t.p) return { why: t.why ? `그러면 ${t.why}` : '나누기엔 좁아' }; const n = findRoom(floorsOf(t.p)[fi], t.info.id); return { p: t.p, focus: [fi, n.id], done: [`${eul(r.name)} 둘로 나눠서 ${eul(n.name)} 만들었어 (${len(n.w)}×${len(n.h)})`, ...side(A, t, [r.id])], notes: t.res.notes };
}
/** 두 방의 쓰임을 서로 바꾼다. 벽은 그대로 */
function trade(P, [fa, a], [fb, b]) {
  const x = findRoom(floorsOf(P)[fa], a), y = findRoom(floorsOf(P)[fb], b), t = [x.type, x.name]; [x.type, x.name] = [y.type, y.name]; [y.type, y.name] = t; const sys = P.house.system;
  for (const [fi, r, o] of [[fa, x, y], [fb, y, x]]) if (r.type === 'entry') { const F = floorsOf(P)[fi]; if (fi) return false; F.openings = F.openings.filter(q => !(q.style === '현관문' && (G.sideOf(o, q) || G.sideOf(r, q)))); const d = G.autoDoor(F, r.id, sys, true); if (!d) return false; F.openings.push(d); } return {};
}
const fixedRoom = r => ['stairs', 'void', 'lift'].includes(r.type);
export function swap(A, a, b) {
  if (a.r.id === b.r.id) return { why: '같은 방이야' }; if (fixedRoom(a.r) || fixedRoom(b.r)) return { why: '계단은 자리를 못 바꿔. 위아래층이 맞아야 해' }; const t = best(A, [P => trade(P, [a.fi, a.r.id], [b.fi, b.r.id])], { big: true });
  return t.p ? { p: t.p, focus: [b.fi, b.r.id], done: [`${josa(a.r.name, '과', '와')} ${b.r.name} 자리를 바꿨어`, ...(t.res.did || [])], notes: t.res.notes } : { why: `그러면 ${t.why || '현관문 달 바깥벽이 없어'}` };
}
/** 방을 어느 쪽으로, 또는 어느 방 옆으로. 조건에 맞는 자리의 방과 바꾼다 */
export function move(A, a, { face, near }) {
  const s = faceIn(A.p, face), d = A.d.floors[a.fi], mid = r => horiz(s) ? r.y + r.h / 2 : r.x + r.w / 2, sign = s === 'E' || s === 'S' ? 1 : -1, ext = r => d.walls.some(w => w.face === s && w.rooms.includes(r.id)), by = (r, q) => SIDES.some(k => touches(r, q, k)); if (!s && !near) return { why: '어디로 옮길지 말해 줘. 예: 안방을 남쪽으로' }; if (fixedRoom(a.r)) return { why: '계단은 자리를 못 바꿔. 위아래층이 맞아야 해' };
  if (s && ext(a.r)) return { why: `${iga(a.r.name)} 이미 ${faceName(A.p, s)}에 닿아 있어` }; if (near && by(a.r, near)) return { why: `${iga(a.r.name)} 이미 ${near.name} 옆이야` };
  const T = d.rooms.filter(q => q.id !== a.r.id && !fixedRoom(q) && q.id !== near?.id && (s ? ext(q) && (mid(q) - mid(a.r)) * sign > 0 : by(q, near))), t = best(A, T.map(q => P => { const o = trade(P, [a.fi, a.r.id], [a.fi, q.id]); return o && { q, cost: Math.abs(areaOf(q) - areaOf(a.r)) + (q.type === 'entry' ? 20 : 0) }; }), { big: true });
  return t.p ? { p: t.p, focus: [a.fi, t.info.q.id], done: [`${eul(a.r.name)} ${s ? faceName(A.p, s) + '으로' : near.name + ' 옆으로'} 옮겼어. ${josa(t.info.q.name, '과', '와')} 자리를 바꿨어`, ...(t.res.did || [])], notes: t.res.notes } : { why: t.why ? `바꿀 만한 자리를 다 해 봤는데 ${t.why}` : '그쪽에 바꿀 만한 방이 없어' };
}
export function retype(A, fi, r, type, name) {
  if (r.type === type && r.name === name) return { why: `이미 ${name}이야`.replace(/([가-힣])이야$/, (_, c) => josa(c, '이야', '야')) }; const t = best(A, [P => { const q = findRoom(floorsOf(P)[fi], r.id); q.type = type; q.name = '\0'; q.name = G.newName(floorsOf(P), name); return { n: q.name }; }], { big: true });
  return t.p ? { p: t.p, focus: [fi, r.id], done: [`${eul(r.name)} ${ro(t.info.n)} 바꿨어`, ...(t.res.did || [])], notes: t.res.notes } : { why: `그러면 ${t.why}` };
}

/* ---------- 창 ---------- */
const winMin = 600;
export function windows(A, fi, r, c) {
  const p = A.p, F0 = floorsOf(p)[fi], sys = p.house.system, f = faceIn(p, c.face), W = wallsOf(F0, sys).filter(w => w.ext && w.rooms.includes(r.id)), mine = W.filter(w => !f || w.face === f), up = fi > 0, ceil = F0.ceiling, near = o => W.find(w => on(w, o)), has = F0.openings.filter(o => o.kind === 'window' && mine.some(w => on(w, o))), at = o => faceName(p, near(o).face);
  if (!W.length) return { why: `${iga(r.name)} 바깥벽에 안 닿아서 창을 못 내` }; if (!mine.length) return { why: `${r.name} ${faceName(p, f)}은 바깥벽이 아니야. 창은 ${[...new Set(W.map(w => faceName(p, w.face)))].join('·')}에 낼 수 있어` };
  const tall = o => { o.h = Math.min(up ? 1300 : 2100, ceil - 100); o.sill = up ? 900 : 100; }, put = (F, w, o, others) => { for (let k = o.w; k >= winMin; k -= 100) { const n = slotOn(w, k, center(o), others); if (n !== null) { o.w = k; o.dir = w.dir; if (w.dir === 'h') { o.x = n; o.y = w.at; } else { o.x = w.at; o.y = n; } return true; } } return false; };
  if (c.act === 'add') { const wet = ROOM_TYPES[r.type]?.wet, pre = c.big ? OPENINGS[5] : wet ? OPENINGS[7] : OPENINGS[6], cs = mine.map(w => P => { const F = floorsOf(P)[fi], o = makeOpening({ ...pre, w: c.big === 'full' ? w.len : c.amount?.mm || pre.w, ...(c.style && !/문/.test(c.style) ? { style: c.style } : {}) }, w, (w.a + w.b) / 2); if (up && o.sill < 900) tall(o); o.h = Math.min(o.h, ceil - o.sill); if (!put(F, w, o, F.openings)) return false; F.openings.push(o); return { o, w, cost: (w.face === 'S' ? 0 : 1) - o.w / 1e3 }; }), t = best(A, cs);
    return t.p ? { p: t.p, focus: [fi, t.info.o.id], done: [`${r.name} ${faceName(p, t.info.w.face)}에 ${len(t.info.o.w)} 창을 냈어`, ...(t.res.did || [])], notes: t.res.notes } : { why: t.why ? `그러면 ${t.why}` : `${r.name} ${f ? faceName(p, f) + ' ' : ''}벽에 창 놓을 자리가 없어` }; }
  if (!has.length) return { why: `${r.name}${f ? ' ' + faceName(p, f) : ''}에 창이 없어` }; const main = [...has].sort((a, b) => b.w * b.h - a.w * a.h);
  if (c.act === 'del') { if (has.length > 1 && !c.all) return { ask: `${r.name}에 창이 ${has.length}개야. 어느 창?`, opts: [...new Set(has.map(o => near(o).face))].map(s => ({ label: faceName(p, s) + ' 창', set: { face: { page: s }, all: true } })).concat({ label: '전부', set: { all: true } }) };
    const t = best(A, [P => { const F = floorsOf(P)[fi]; F.openings = F.openings.filter(o => !has.some(v => v.id === o.id)); return {}; }]); const refill = t.p && t.res.did?.some(v => /창/.test(v)); return t.p && !refill ? { p: t.p, focus: [fi, r.id], done: [`${r.name} 창 ${has.length}개를 없앴어`], notes: t.res.notes } : { why: refill ? `창을 없애면 ${r.name} 햇빛이 법 기준(바닥의 10분의 1)보다 모자라` : `그러면 ${t.why}` }; }
  const list = c.act === 'grow' || c.act === 'move' ? main.slice(0, 1) : c.all || c.act === 'change' ? main : main.slice(0, 1), done = [], why = [];
  const t = best(A, [P => { const F = floorsOf(P)[fi]; let n = 0; for (const { id } of list) { const o = F.openings.find(v => v.id === id), w = near(o), rest = F.openings.filter(v => v !== o), was = { ...o }, cm = c.amount?.mm; if (c.act === 'move') return false;
      if (c.tall) { const h = clamp(cm && c.amount.abs ? cm : o.h + (c.act === 'shrink' ? -1 : 1) * (cm || 300), 300, ceil - 100); o.h = h; o.sill = Math.min(o.sill, ceil - h); if (o.h === was.h) continue; done.push(`${r.name} 창 높이를 ${len(was.h)}에서 ${len(o.h)}로 바꿨어`); n++; continue; }
      if (c.act === 'change' && c.style && !c.big) { if (/문/.test(c.style)) { why.push('창은 미서기창, 프로젝트창, 시스템창, 고정창 중에 골라'); continue; } if (o.style === c.style) { why.push(`이미 ${c.style}이야`); continue; } o.style = c.style; done.push(`${r.name} ${at(was)} 창을 ${ro(c.style)} 바꿨어`); n++; continue; }
      const k = c.amount?.k || (c.amount?.pct ? 1 + c.amount.pct / 100 * (c.act === 'shrink' ? -1 : 1) : 0), goal = c.big === 'full' ? w.len - 300 : cm ? (c.amount.abs ? cm : o.w + (c.act === 'shrink' ? -cm : cm)) : k ? snap(o.w * k) : o.w + (c.act === 'shrink' ? -300 : 600); if (c.big) tall(o); o.w = Math.max(400, goal); put(F, w, o, rest); if (o.w < was.w && c.act !== 'shrink' && !c.amount?.abs) Object.assign(o, { w: was.w, x: was.x, y: was.y }); if (o.w <= was.w && c.act === 'grow' && !c.big && !c.amount?.abs) { o.h = Math.min(ceil - 100, o.h + 300); o.sill = Math.max(up ? 900 : 100, Math.min(o.sill, ceil - o.h - 100)); o.h = Math.min(o.h, ceil - o.sill); }
      if (o.w === was.w && o.h === was.h) { why.push('벽에 더 넓힐 자리가 없어'); continue; } n++; done.push(`${r.name} ${at(was)} 창을 ${len(was.w)}×${len(was.h)}에서 ${len(o.w)}×${len(o.h)}로 ${o.w * o.h > was.w * was.h ? '키웠어' : '줄였어'}`); } return n && {}; }]);
  if (c.act === 'move') return { why: '창 옮기기는 도면에서 창을 끄는 게 빨라. 새로 내려면 "안방 남쪽에 창"처럼 말해' }; const undone = t.p && c.act === 'shrink' && t.res.did?.some(v => /창/.test(v)); return t.p && !undone ? { p: t.p, focus: [fi, list[0].id], done: [...done, ...(t.res.did || [])], notes: t.res.notes } : { why: undone ? `더 줄이면 ${r.name} 햇빛이 법 기준(바닥의 10분의 1)보다 모자라` : why[0] || `그러면 ${t.why}` };
}

/* ---------- 문 ---------- */
export function doors(A, fi, rs, c) {
  const p = A.p, F0 = floorsOf(p)[fi], sys = p.house.system, W = wallsOf(F0, sys), [r, q] = rs, name = id => findRoom(F0, id)?.name || '바깥', f = faceIn(p, c.face), wallOf = o => W.find(w => on(w, o)), pair = o => { const w = wallOf(o); return w.rooms.map(name).join('↔'); };
  const list = F0.openings.filter(o => { if (o.kind !== 'door') return false; const w = wallOf(o); if (!w) return false; if (c.front) return w.ext; if (c.mid && o.style !== '중문') return false; if (c.out && !w.ext) return false; return (!r || w.rooms.includes(r.id)) && (!q || w.rooms.includes(q.id)); });
  if (c.act === 'add') { const nm = r?.name || '집'; const t = best(A, [P => { const F = floorsOf(P)[fi]; let o;
      if (q) o = between(F, sys, r.id, q.id, c.amount?.mm || (c.mid ? 1200 : 900), c.mid ? 'mid' : /미닫/.test(c.style || '') ? 'slide' : 'hinged', true); else if (c.out) { const ws = W.filter(w => w.ext && (!r || w.rooms.includes(r.id)) && (!f || w.face === f)).sort((a, b) => b.len - a.len); for (const w of ws) { const k = c.amount?.mm || 1000, n = slotOn(w, k, (w.a + w.b) / 2, F.openings); if (n !== null) { o = makeOpening({ ...OPENINGS[0], w: k, style: c.front ? '현관문' : c.style || '여닫이문' }, w, n); break; } } if (o) F.openings.push(o); }
      else if (r) { o = G.autoDoor(F, r.id, sys); if (o) { if (c.style) o.style = c.style; if (c.mid) { o.style = '중문'; } F.openings.push(o); } } return o && o !== true && { o }; }]); if (!t.p) return { why: t.why ? `그러면 ${t.why}` : q && !W.some(w => w.rooms.includes(r.id) && w.rooms.includes(q.id)) ? `${josa(r.name, '과', '와')} ${iga(q.name)} 붙어 있지 않아` : c.out && r && F0.openings.some(o => o.kind === 'window' && o.sill <= 100 && o.h >= 2000 && G.sideOf(r, o)) ? `${r.name}은 바닥까지 내려온 큰 창으로 이미 나갈 수 있어`.replace(/^(.*?)은 바닥/, (_, n) => josa(n, '은', '는') + ' 바닥') : c.out && fi ? '위층에는 바깥으로 나가는 문을 못 내' : `${nm} 벽에 문 달 자리가 없어` };
    const w = W.find(w => on(w, t.info.o)); return { p: t.p, focus: [fi, t.info.o.id], done: [`${w.ext ? `${name(w.rooms.find(Boolean))} ${faceName(p, w.face)}에 바깥문을` : `${w.rooms.map(name).join('과 ')} 사이에 ${t.info.o.style === '여닫이문' ? '문' : t.info.o.style}을`} 달았어`.replace(/([가-힣0-9])과 (?=[^과]* 사이)/, (_, x) => josa(x, '과', '와') + ' ')], notes: t.res.notes }; }
  if (!list.length) return { why: `${r ? r.name + '에' : '집에'} 그런 문이 없어` };
  if (list.length > 1 && !c.all && !['change', 'grow'].includes(c.act)) return { ask: `${r?.name || '집'}에 문이 ${list.length}개야. 어느 문?`, opts: list.map(o => ({ label: pair(o), set: { only: o.id, all: true } })) }; const L = c.only ? list.filter(o => o.id === c.only) : list, done = []; let why = '';
  const t = best(A, [P => { const F = floorsOf(P)[fi]; let n = 0; if (c.act === 'del') { F.openings = F.openings.filter(o => !L.some(v => v.id === o.id)); done.push(`${L.map(pair).join(', ')} 문을 없앴어`); return {}; }
    for (const { id } of L) { const o = F.openings.find(v => v.id === id), w = wallOf(o), was = { ...o }; if (c.act === 'turn') { o.flip = (o.flip || 0) ^ (c.flipIn ? 2 : 1); n++; done.push(`${pair(was)} 문을 반대로 열리게 했어`); continue; }
      if (c.act === 'change' && c.style) { if (/창|지붕/.test(c.style) || o.style === c.style || (o.style === '현관문' && !c.front)) { why = o.style === c.style ? `이미 ${c.style}이야` : '문은 여닫이문, 미닫이문, 중문 중에 골라'; continue; } o.style = c.style; if (c.style === '양여닫이문') o.w = Math.max(o.w, 1500); n++; done.push(`${pair(was)} 문을 ${ro(c.style)} 바꿨어`); if (c.style !== '양여닫이문') continue; }
      const cm = c.amount?.mm, want = clamp(cm ? (c.amount.abs ? cm : o.w + (c.act === 'shrink' ? -cm : cm)) : o.w + (c.act === 'shrink' ? -100 : 100), 600, 2400), at = slotOn(w, want, center(o), F.openings.filter(v => v !== o)); if (at === null || want === was.w) { why = why || '벽에 더 넓힐 자리가 없어'; if (o.style !== was.style) Object.assign(o, was); continue; } o.w = want; if (w.dir === 'h') o.x = at; else o.y = at; n++; if (o.style === was.style) done.push(`${pair(was)} 문을 ${len(was.w)}에서 ${len(want)}로 ${want > was.w ? '넓혔어' : '줄였어'}`); } return n && {}; }]);
  return t.p ? { p: t.p, focus: [fi, L[0].id], done, notes: t.res.notes } : { why: why || `그러면 ${t.why}` };
}

/* ---------- 집 전체 ---------- */
export function whole(A, c) {
  const p = clone(A.p), H = p.house, ok = (done, more) => { const res = judge(A, p, more); return res.ok ? { p, done: [...done, ...res.did], notes: res.notes, whole: true } : { why: `그러면 ${res.why}` }; };
  if (c.op === 'flip') { G.transformHouse(p, c.how, doorSwing); return ok([c.how === 'x' ? '집을 좌우로 뒤집었어' : '집을 위아래로 뒤집었어']); } if (c.op === 'rotate') { for (let i = 0; i < c.turns; i++) G.transformHouse(p, 'r', doorSwing); if (derive(p).warnings.some(w => /대지/.test(w.msg)) && !A.out) G.centerOnSite(p); return ok([`집을 ${c.turns === 2 ? '180도' : c.turns === 3 ? '왼쪽으로 90도' : '오른쪽으로 90도'} 돌렸어`], { turned: true }); }
  if (c.op === 'center') { G.centerOnSite(p); return ok(['집을 땅 가운데로 옮겼어']); }
  if (c.op === 'roof') { if (H.roof.type === c.style) return { why: `이미 ${c.style}이야`.replace('평지붕이야', '평지붕이야') }; if (!['박공', '외쪽', '모임', '평지붕'].includes(c.style)) return { why: '지붕은 박공, 외쪽, 모임, 평지붕 중에 골라' }; H.roof.type = c.style; if (c.style !== '평지붕' && !H.roof.pitch) H.roof.pitch = .4; return ok([`지붕을 ${ro(c.style)} 바꿨어`]); }
  if (c.op === 'ceiling') { const fs = c.floor === undefined ? H.floors : [H.floors[c.floor === 'up' ? H.floors.length - 1 : c.floor === 'down' ? 0 : c.floor]].filter(Boolean), mm = c.amount?.mm; if (!fs.length) return { why: '그 층이 없어' }; const was = fs[0].ceiling; for (const f of fs) { const gap = f.height - f.ceiling, v = clamp(mm && c.amount.abs ? mm : f.ceiling + c.dir * (mm || 100), 2100, 4000); f.ceiling = v; f.height = v + gap; } return fs[0].ceiling === was ? { why: `이미 ${len(was)}야` } : ok([`${c.floor === undefined && fs.length > 1 ? '모든 층 ' : ''}천장을 ${len(was)}에서 ${len(fs[0].ceiling)}로 ${fs[0].ceiling > was ? '높였어' : '낮췄어'}. 층고도 같이 바뀌었어`]); }
  if (c.op === 'dropfloor') { const i = c.floor === 'up' ? H.floors.length - 1 : c.floor === 'down' ? 0 : c.floor; if (!H.floors[i]) return { why: `${i + 1}층이 없어` }; if (H.floors.length < 2) return { why: '한 층뿐이라 못 없애' }; if (i < H.floors.length - 1) return { why: '맨 위층부터 없앨 수 있어' }; const n = H.floors[i]; G.removeFloor(H.floors, i); const o = ok([`${eul(n.name)} 없앴어. 방 ${n.rooms.length}개가 같이 지워졌어`]); return o; }
  /* scale */ const now = grossOf(H.floors), am = c.amount, d = am?.m2 || (am?.pct ? now * am.pct / 100 : 0), goal = am?.k ? now * am.k : am?.abs && am.m2 ? am.m2 : am?.abs && am.pct ? now * am.pct / 100 : now + c.dir * (d || now * .1), shape = [[1, 1], [1.7, .4], [.4, 1.7], [2, 0], [0, 2]]; let top = null, why = '';
  if (am?.mm) return { why: '집 전체는 평이나 ㎡로 말해. 예: 집을 30평으로' }; for (const [ax, ay] of shape) { const q = clone(A.p), s = stretchTo(q.house.floors, goal, { ax, ay, system: H.system, climate: p.site.climate }); if (!s || Math.abs(s.area - goal) > goal * .04) { why ||= '방 비례가 망가져'; continue; } q.house.floors = s.floors; widenWindows(q.house.floors, H.system, p.site.climate); const res = judge(A, q); if (!res.ok) { why = res.why; continue; } if (!top || res.cost < top.cost) top = { q, res, cost: res.cost, area: s.area }; }
  return top ? { p: top.q, whole: true, done: [`집을 ${m2(now)}에서 ${m2(top.area)}(${(top.area / 3.305785).toFixed(1)}평)로 ${top.area > now ? '늘렸어' : '줄였어'}. 방마다 고르게 나눴어`, ...top.res.did], notes: top.res.notes } : { why: `${m2(goal)}까지는 못 가. ${why ? `그러면 ${why}` : '방 비례가 망가져'}` };
}
export { state };
