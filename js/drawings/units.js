// 여러 집·가게 건물(isComplex)의 도면 공용 계산: 세대 나누기, 전용면적, 필로티 기둥과 주차 칸, 세대별 면적표 A-003-2.
// 단독주택이면 on=false 이고 아무것도 더하지 않는다.
import { LW, AREA, line, rect, poly, text, table, sheet, viewTitle, textW } from './frame.js';
import { unionRects, ROOM_TYPES, PYEONG } from '../core/model.js';
import { unitsOf, unitIndex, unitSummary, pilotiOf } from '../core/units.js';
import { isComplex, useOf } from '../data/uses.js';
import { parkingFor } from '../engine/rules.js';

const a2 = v => (Math.round(v * 100) / 100).toFixed(2), py = v => (v / PYEONG).toFixed(1), area = l => l.reduce((s, r) => s + r.w * r.h, 0) / 1e6;
export const POST = 500, BEAM = 600, CAR = [2500, 5000]; // 필로티 기둥 한 변, 2층 바닥 밑 보 높이(대표값), 일반형 주차칸
/** project 를 못 받는 함수용: 가게·공용 복도·유리문이 있거나 집이 둘 이상인가 */
const seen = new WeakMap();
export function manyUnits(d) { if (!seen.has(d)) { const us = unitsOf(d), special = d.floors.some(f => f.rooms.some(r => ['shop', 'office', 'core'].includes(r.type))); seen.set(d, special || us.filter(u => u.kind === 'home').length > 1 ? us : null); } return seen.get(d); }

const memo = new WeakMap(), NONE = { on: false, units: [], of: new Map(), posts: [], stalls: [], piloti: { rects: [], area: 0, posts: [] } };
/** {on, units:[…, net:전용㎡, pub:나눠 가진 공용㎡], of:방 id→세대, sum, use, piloti, posts, stalls:[{box,lane,dir}], cars} */
export function bld(p, d) {
  if (!isComplex(p)) return NONE; const key = JSON.stringify([p.house.use, p.house.pos, p.site.poly, p.site.roads]), c = memo.get(d); if (c?.key === key) return c;
  const units = unitsOf(d), of = unitIndex(units), piloti = pilotiOf(d, unionRects); units.forEach(u => { u.net = netArea(d, u, of); });
  const own = units.filter(u => u.kind !== 'common'), net = own.reduce((s, u) => s + u.net, 0) || 1, rest = Math.max(0, d.areas.gross - net); own.forEach(u => { u.pub = rest * u.net / net; });
  const out = { key, on: true, units, of, sum: unitSummary(units), use: useOf(p), piloti, posts: piloti.posts, rest }; out.stalls = stallsIn(p, d, piloti); out.cars = needCars(p, d); memo.set(d, out); return out;
}
/** 전용면적: 바깥벽과 세대 경계벽의 안쪽 면으로 둘러싼 넓이(집 안 칸막이는 넣는다) */
function netArea(d, u, of) {
  return d.floors.reduce((s, f) => { const rs = u.rooms.filter(r => r.f.index === f.index && !ROOM_TYPES[r.type]?.noArea).map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h })); if (!rs.length) return s;
    const edge = f.walls.filter(w => w.rooms.some(id => of.get(id) === u) && (w.ext || of.get(w.rooms[0]) !== of.get(w.rooms[1]))).map(w => { const e = w.thick / 2; return w.dir === 'h' ? { x: w.a - e, y: w.at - e, w: w.b - w.a + 2 * e, h: w.thick } : { x: w.at - e, y: w.a - e, w: w.thick, h: w.b - w.a + 2 * e }; }); return s + area(unionRects(rs, edge)); }, 0);
}
/** 주차 대수: 법규 화면과 같은 계산 */
export const needCars = (p, d) => parkingFor(p, d).cars;
const hit = (a, b, m = 0) => a.x < b.x + b.w - m && b.x < a.x + a.w - m && a.y < b.y + b.h - m && b.y < a.y + a.h - m;
/** 필로티 주차 칸. 도로 쪽을 먼저 보고, 차가 곧장 밖으로 나갈 수 있는 자리만 센다. 집 좌표 mm → [{box, lane(차 나가는 길), dir}] */
function stallsIn(p, d, pil) {
  if (!pil.rects.length) return []; const low = d.floors[0].rects.map(r => ({ x: r.x - 150, y: r.y - 150, w: r.w + 300, h: r.h + 300 })), posts = pil.posts.map(([x, y]) => ({ x: x - POST / 2, y: y - POST / 2, w: POST, h: POST })), xs = pil.rects, x0 = Math.min(...xs.map(r => r.x)), x1 = Math.max(...xs.map(r => r.x + r.w)), y0 = Math.min(...xs.map(r => r.y)), y1 = Math.max(...xs.map(r => r.y + r.h));
  const hp = p.house.pos, inside = b => { for (const [u, v] of [[.02, .02], [.98, .02], [.02, .98], [.98, .98], [.5, .5], [.5, .02], [.5, .98], [.02, .5], [.98, .5]]) { const x = b.x + b.w * u, y = b.y + b.h * v; if (!xs.some(r => x >= r.x - 300 && x <= r.x + r.w + 300 && y >= r.y - 300 && y <= r.y + r.h + 300)) return false; } return true; };
  const on = d.edges.filter(e => e.road).map(e => e.face), P = p.site.poly, room = (side) => { // 집 밖으로 나가 돌릴 자리
    const X = P.map(q => q[0] - hp.x), Y = P.map(q => q[1] - hp.y); return { S: Math.max(...Y) - y1, N: y0 - Math.min(...Y), E: Math.max(...X) - x1, W: x0 - Math.min(...X) }[side]; };
  let best = [], score = -1; for (const dir of ['S', 'N', 'E', 'W']) {
    const v = dir === 'S' || dir === 'N', [w, h] = v ? CAR : [CAR[1], CAR[0]], got = [], a0 = v ? x0 : y0, a1 = v ? x1 - w : y1 - h; if (!on.includes(dir) && room(dir) < 3500) continue;
    const rows = v ? [dir === 'S' ? y1 - h - 100 : y0 + 100] : [dir === 'E' ? x1 - w - 100 : x0 + 100]; // 길 쪽 한 줄
    for (const c of rows) for (let a = a0; a <= a1 + 1; a += 50) { const box = v ? { x: a, y: c, w, h } : { x: c, y: a, w, h }; if (!inside(box) || low.some(q => hit(box, q)) || posts.some(q => hit(box, q)) || got.some(q => hit(box, q.box, 1))) continue;
      const lane = dir === 'S' ? { x: box.x, y: box.y + h, w, h: Math.max(0, y1 - box.y - h) } : dir === 'N' ? { x: box.x, y: y0, w, h: Math.max(0, box.y - y0) } : dir === 'E' ? { x: box.x + w, y: box.y, w: Math.max(0, x1 - box.x - w), h } : { x: x0, y: box.y, w: Math.max(0, box.x - x0), h }; got.push({ box, lane, dir }); }
    const sc = got.length + (on.includes(dir) ? .5 : 0); if (got.length && sc > score) { best = got; score = sc; } }
  return best;
}

/* ---------- 그림 ---------- */
/** 평면도에 얹는 세대 경계선과 방화문 표시. V=plan-parts 시야 */
export function unitMarks(p, d, f, V) {
  const B = bld(p, d); if (!B.on) return ''; let s = ''; const c = '#b3261e';
  for (const w of f.walls) { if (w.ext || !w.rooms[0] || !w.rooms[1] || B.of.get(w.rooms[0]) === B.of.get(w.rooms[1])) continue; const P = a => w.dir === 'h' ? [V.x(a), V.y(w.at)] : [V.x(w.at), V.y(a)], cut = w.openings.map(o => { const m = w.dir === 'h' ? o.x : o.y; return [m - o.w / 2, m + o.w / 2, o]; }).sort((a, b) => a[0] - b[0]); let a = w.a;
    for (const [q, r] of [...cut, [w.b, w.b]]) { if (q - a > 50) s += line(...P(a), ...P(q), { w: 0.45, dash: 'site', color: c }); a = r; }
    for (const [q, r, o] of cut) if (o.kind === 'door' && o.style === '현관문') { const m = P((q + r) / 2), t = w.thick / 2 * V.k + 2.2, k = B.of.get(w.rooms[0])?.kind === 'common' ? -1 : 1, at = w.dir === 'h' ? [m[0] + (r - q) / 2 * V.k + 3, m[1] + k * t] : [m[0] + k * (t + 1.5), m[1] - (r - q) / 2 * V.k - 1.8]; s += text(at[0], at[1], '방화문', { size: 1.8, mid: true, bold: true, fill: c, bg: true }); } }
  return s;
}
/** 필로티 바닥(1층): 위층 외곽 점선, 기둥, 주차 칸과 나가는 길 */
export function pilotiPlan(p, d, V, busy = []) {
  const B = bld(p, d); if (!B.on || !B.piloti.rects.length) return ''; let s = '';
  for (const r of B.piloti.rects) { const q = V.box(r); s += rect(q.x, q.y, q.w, q.h, { stroke: 'none', fill: '#f6f6f3' }); }
  for (const l of d.floors[1].loops) s += poly(l.map(q => [V.x(q[0]), V.y(q[1])]), { w: LW.thin, dash: 'hidden' });
  B.stalls.forEach((t, i) => { const q = V.box(t.box), v = t.dir === 'S' || t.dir === 'N', cx = q.x + q.w / 2, cy = q.y + q.h / 2, sg = t.dir === 'S' || t.dir === 'E' ? 1 : -1; s += rect(q.x, q.y, q.w, q.h, { w: LW.main, fill: '#fff' });
    const e = v ? [cx, cy + sg * (q.h / 2 - 2)] : [cx + sg * (q.w / 2 - 2), cy], b = v ? [cx, e[1] - sg * 7] : [e[0] - sg * 7, cy]; s += line(...b, ...e, { w: LW.thin }) + poly(v ? [e, [e[0] - 1, e[1] - sg * 2], [e[0] + 1, e[1] - sg * 2]] : [e, [e[0] - sg * 2, e[1] - 1], [e[0] - sg * 2, e[1] + 1]], { fill: '#000', w: LW.hair });
    const k = Math.min(1, (v ? q.w : q.h) / 24); s += text(cx, cy - 1.6 * (v ? 1 : 1) - (v ? sg * 2 : 0), `주차 ${i + 1}`, { size: 2.6 * Math.max(.75, k), bold: true, mid: true }) + text(cx - (v ? 0 : 0), cy + 1.9 - (v ? sg * 2 : 0), '2.5×5.0m', { size: 2 * Math.max(.8, k), mid: true }); });
  for (const [x, y] of B.posts) { const q = V.box({ x: x - POST / 2, y: y - POST / 2, w: POST, h: POST }); s += rect(q.x, q.y, q.w, q.h, { w: LW.cut, fill: '#555' }); }
  const big = [...B.piloti.rects].sort((a, b) => b.w * b.h - a.w * a.h)[0], free = [...B.piloti.rects].map(r => ({ r, n: B.stalls.reduce((m, t) => m + Math.max(0, Math.min(r.x + r.w, t.box.x + t.box.w) - Math.max(r.x, t.box.x)) * Math.max(0, Math.min(r.y + r.h, t.box.y + t.box.h) - Math.max(r.y, t.box.y)), 0) })).sort((a, b) => (b.r.w * b.r.h - b.n) - (a.r.w * a.r.h - a.n))[0].r || big;
  let sp = null; const tw = Math.max(textW('필로티(지붕 있는 주차장)', 2.4), 20), W = tw / V.k, H = 9 / V.k; for (let x = free.x + 200; x + W < free.x + free.w - 100 && !sp; x += 250) for (let y = free.y + 200; y + H < free.y + free.h - 100; y += 250) { const b = { x, y, w: W, h: H }; if (!B.stalls.some(t => hit(b, t.box)) && !B.posts.some(t => hit(b, { x: t[0] - 300, y: t[1] - 300, w: 600, h: 600 }))) { sp = b; break; } }
  if (sp) s += text(V.x(sp.x + W / 2), V.y(sp.y + H / 2) - 1.8, '필로티(지붕 있는 주차장)', { size: 2.4, bold: true, mid: true }) + text(V.x(sp.x + W / 2), V.y(sp.y + H / 2) + 1.8, `${B.piloti.area.toFixed(1)}㎡, 연면적 제외`, { size: 2, mid: true });
  return s;
}
const KIND = { home: '주택', shop: '근린생활시설', common: '공용' };
/** 층에서 쓰는 용도 글자 */
export function floorUse(p, d, f) { const B = bld(p, d); if (!B.on) return '단독주택'; const k = new Set(f.rooms.map(r => B.of.get(r.id)?.kind).filter(Boolean)), a = []; if (k.has('shop')) a.push(f.rooms.some(r => r.type === 'office') && !f.rooms.some(r => r.type === 'shop') ? '사무소(근생)' : '근린생활시설'); if (k.has('home')) a.push(/공동주택/.test(B.use.legal) ? '다세대주택' : '다가구주택'); if (!a.length && k.has('common')) a.push('계단실(공용)'); if (f.index === 0 && B.piloti.area > 1) a.push('필로티 주차'); return a.join(', '); }
export const scaleText = B => [B.sum.homes.length ? `집 ${B.sum.homes.length}세대` : '', B.sum.shops.length ? `가게 ${B.sum.shops.length}칸` : ''].filter(Boolean).join(', ');
/** 세대별 면적표 + 실별 면적표 (A-003-2…) */
export function unitSheets(p, d) {
  const B = bld(p, d); if (!B.on) return []; const own = B.units.filter(u => u.kind !== 'common'), X = AREA.x + 5, W = [{ w: 22, label: '호수', align: 'middle' }, { w: 30, label: '용도', align: 'middle' }, { w: 16, label: '층', align: 'middle' }, { w: 22, label: '전용(㎡)', align: 'end' }, { w: 22, label: '공용 몫(㎡)', align: 'end' }, { w: 22, label: '합계(㎡)', align: 'end' }, { w: 16, label: '평', align: 'end' }];
  const fl = u => { const a = u.floors.map(i => i + 1); return a.length > 1 ? `${a[0]}~${a[a.length - 1]}` : String(a[0]); }, rows = own.map(u => [u.name, KIND[u.kind], fl(u), a2(u.net), a2(u.pub), a2(u.net + u.pub), py(u.net + u.pub)]), S = k => own.reduce((s, u) => s + u[k], 0); rows.push(['합계', '', '', a2(S('net')), a2(S('pub')), a2(d.areas.gross), py(d.areas.gross)]);
  const t1 = table(X, 33, W, rows, { size: 2.5, row: Math.min(6.6, 150 / (rows.length + 1)) }); let s = viewTitle(X + 75, 24, '세대별 면적표') + t1.svg, y = 33 + t1.h + 20;
  const by = d.floors.map(f => { const q = k => f.rooms.filter(r => B.of.get(r.id)?.kind === k && !ROOM_TYPES[r.type]?.noArea).reduce((a, r) => a + r.area, 0); return [f.name, a2(q('home')), a2(q('shop')), a2(q('common')), a2(f.area), f.index ? '-' : a2(B.piloti.area)]; });
  const C2 = [{ w: 20, label: '층', align: 'middle' }, { w: 26, label: '주택', align: 'end' }, { w: 26, label: '가게·사무실', align: 'end' }, { w: 26, label: '공용', align: 'end' }, { w: 26, label: '바닥면적', align: 'end' }, { w: 26, label: '필로티(제외)', align: 'end' }]; s += viewTitle(X + 75, y - 9, '층별 쓰임(㎡, 벽 중심선)') + table(X, y, C2, by, { size: 2.5, row: 6 }).svg;
  const rank = a => { const i = own.findIndex(u => u.name === a[0]); return i < 0 ? 999 : i; };
  const list = d.floors.flatMap(f => f.rooms.filter(r => !ROOM_TYPES[r.type]?.noArea).map(r => [B.of.get(r.id)?.name || '-', f.name, r.name, `${Math.round(r.w).toLocaleString('en-US')}×${Math.round(r.h).toLocaleString('en-US')}`, a2(r.area)])).sort((a, b) => rank(a) - rank(b)), C3 = [{ w: 19, label: '호수', align: 'middle' }, { w: 13, label: '층', align: 'middle' }, { w: 43, label: '방 이름' }, { w: 36, label: '가로×세로(mm)', align: 'middle' }, { w: 26, label: '면적(㎡)', align: 'end' }], per = 42, out = [];
  const notes = ['전용면적은 바깥벽과 세대 경계벽의 안쪽 면으로 잰 넓이. 집 안 칸막이벽은 들어간다.', '공용 몫은 연면적에서 전용 합계를 뺀 나머지(계단·복도·벽)를 전용면적 비율로 나눈 어림값. 분양·등기 면적은 건축사가 집합건축물대장 기준으로 다시 계산.', '필로티 주차장은 연면적에 넣지 않았다. 건축면적에는 들어간다. 허가권자 확인.', `주용도: ${B.use.legal}.`, B.use.homeFloors ? `주택으로 쓰는 층은 ${B.sum.homeFloors}개 층(한도 ${B.use.homeFloors}), 주택 바닥면적 합계 ${a2(B.sum.homeArea)}㎡(한도 ${B.use.homeArea}㎡). 지하·필로티 산정은 건축사 확인.` : '', '실별 면적은 벽 중심선 기준이라 전용면적보다 크다.'].filter(Boolean);
  const part = (x, l) => viewTitle(x + 68, 24, '실별 면적표') + table(x, 33, C3, l, { size: 2.3, row: 5.4 }).svg; s += part(AREA.x + 172, list.slice(0, per)); const mk = (b, i) => sheet({ id: 'units' + (i || ''), no: 'A-003-' + (2 + i), title: i ? `실별 면적표 ${i + 1}` : '세대별 면적표', project: p, body: b, notes }); out.push(mk(s, 0));
  for (let i = per, n = 1; i < list.length; i += per * 2, n++) out.push(mk(part(AREA.x + 8, list.slice(i, i + per)) + (list.length > i + per ? part(AREA.x + 172, list.slice(i + per, i + per * 2)) : ''), n));
  return out;
}
/** 난방 배관을 안 까는 방인가(가게·공용) */
export const coldRoom = (p, d, id) => { const B = bld(p, d); return B.on && B.of.get(id)?.kind !== 'home'; };
/** 가게 간판 자리. 1층 가게가 유리문·통유리로 바깥을 보는 벽마다 하나 → [{text, w:벽, c:가운데, len, z:아래 높이(GL), h, floor}] 집 좌표 mm */
export function signsOf(p, d) {
  const B = bld(p, d), f = d.floors[0], out = []; if (!B.on || !f) return out;
  for (const u of B.units.filter(u => u.kind === 'shop' && u.floor === 0)) { const best = []; for (const r of u.rooms.filter(r => r.f.index === 0)) for (const w of f.walls) { if (!w.ext || !w.rooms.includes(r.id)) continue; const os = w.openings.filter(o => o.style === '유리문' || (o.kind === 'window' && (o.sill || 0) < 300)); if (!os.length) continue;
      const m = os.map(o => w.dir === 'h' ? o.x : o.y), a = Math.max(w.a + 150, Math.min(...os.map((o, i) => m[i] - o.w / 2))), b = Math.min(w.b - 150, Math.max(...os.map((o, i) => m[i] + o.w / 2))), z = f.z0 + Math.max(...os.map(o => (o.sill || 0) + o.h)) + 200, h = Math.min(700, f.z1 - z - 100); if (h >= 300) best.push({ text: /^(가게|상가|점포|사무실|매장)( ?(왼쪽|오른쪽|가운데|\d+))?$/.test(r.name) ? u.name : r.name, w, c: (a + b) / 2, len: b - a, z, h, floor: 0, door: os.some(o => o.kind === 'door') }); }
    const s = best.sort((a, b) => b.door - a.door || b.len - a.len)[0]; if (s) out.push(s); }
  return out;
}
