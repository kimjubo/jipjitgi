// 오른쪽(모바일은 아래) 설정판: 고른 것 / 추가 / 집 전체. 점검판은 review-panel.js
import { ROOM_TYPES, MAX_FLOORS } from '../core/model.js';
import { h, btn, field, fmt, note, group, row, more } from '../core/ui.js';
import { innerRect, doorSwing } from '../drawings/plan-parts.js';
import { USES, useId, isComplex } from '../data/uses.js';
import { unitsOf, unitSummary } from '../core/units.js';
import { useGap } from './repeat.js';
import * as G from './geom.js';
import { reviewPlan } from './advice.js';
import { summary } from './drafts.js';
import { drawPalette } from './palette.js';
import { addLift, removeLift } from './lift.js';
import { LIFT, isLift } from '../engine/lift.js';
const mm = (label, id, value, onchange, more = {}) => field(label, { type: 'number', id, value: Math.round(value), step: 100, inputmode: 'numeric', suffix: 'mm', onchange: v => { if (Number.isFinite(v)) onchange(v); }, ...more });
const color = t => h('i.sw', { style: { background: ROOM_TYPES[t]?.color || 'var(--panel2)' } });
/** 넓이를 감 오게 */
const feel = a => a < 2.5 ? '변기 하나 들어갈 크기' : a < 25 ? `주차 칸 ${fmt.n(a / 12.5, 1)}개 크기` : `주차 칸 ${fmt.n(a / 12.5, 0)}개 크기`;

const rid = (id, o) => Object.assign(row(o), { id }), fold = (id, title, ...kids) => Object.assign(more(title, h('div.pn', kids)), { id }); // id 가 있어야 다시 그릴 때 펼침과 초점이 남는다
/** 고른 것의 이름. 없으면 집 정보 */
export function propsTitle({ S, store }) { const k = S.sel, f = store.derived.floors[S.floor]; return !k ? '집 정보' : k.kind === 'room' ? f.rooms.find(r => r.id === k.id)?.name || '방' : k.kind === 'open' ? store.project.house.floors[S.floor].openings.find(o => o.id === k.id)?.style || '문·창' : f.walls.some(w => w.ext && w.dir === k.dir && Math.abs(w.at - k.at) < 1 && w.a >= k.a - 1 && w.b <= k.b + 1) ? '바깥벽' : '안쪽 벽'; }

/** ctx: {S, store, commit, stage, select(sel), redraw(), setTab(id)} */
export function propsPanel(ctx) {
  const { S, store } = ctx, d = store.derived, f = d.floors[S.floor], k = S.sel;
  if (k?.kind === 'room') { const r = f.rooms.find(q => q.id === k.id); if (r) return roomPanel(ctx, d, f, r); }
  if (k?.kind === 'open') { const w = f.walls.find(w => w.openings.some(o => o.id === k.id)), o = w ? w.openings.find(o => o.id === k.id) : f.orphans.find(o => o.id === k.id); if (o) return openPanel(ctx, f, w, o); }
  if (k?.kind === 'wall') return wallPanel(ctx, f, k);
  return homePanel(ctx, d, f);
}
function roomPanel({ S, store, commit, select, stage, say = () => {} }, d, f, r) {
  const fi = S.floor, sys = store.project.house.system, I = innerRect(r, f), wallMode = S.mode === 'wall';
  const ed = (label, fn) => commit(label, fl => fn(fl[fi].rooms.find(q => q.id === r.id), fl));
  const size = (side, axis) => v => { v = Math.max(G.MIN, v); const h_ = axis === 'y', to = (h_ ? r.y : r.x) + v; commit('방 크기', fl => { if (S.push) { const e = side === 'E' ? ['v', r.x + r.w, r.y, r.y + r.h] : ['h', r.y + r.h, r.x, r.x + r.w]; G.pushWall(fl, fi, G.wallRun(fl[fi], ...e), to, sys); } else G.resizeRoom(fl, fi, r.id, side, { [axis]: to }, sys); }); };
  const has = kind => f.walls.some(w => w.rooms.includes(r.id) && w.openings.some(o => kind === 'window' ? o.kind === 'window' : o.kind !== 'window')), ext = f.walls.some(w => w.ext && w.rooms.includes(r.id));
  const add = (kind) => commit(kind === 'door' ? '문 추가' : '창 추가', fl => { const o = kind === 'door' ? G.autoDoor(fl[fi], r.id, sys) : G.autoWindow(fl[fi], r.id, sys); if (o) { fl[fi].openings.push(o); S.sel = { kind: 'open', id: o.id }; } });
  const up = store.project.house.floors[fi + 1], upHas = up?.rooms.some(q => (r.type === 'lift' ? ['lift'] : ['stairs', 'void']).includes(q.type) && G.overlap(q, r));
  const doors = f.walls.filter(w => w.rooms.includes(r.id)).flatMap(w => w.openings.map(o => rid('pl-o-' + o.id, { title: o.style, sub: w.ext ? '바깥쪽' : `${f.rooms.find(q => q.id === w.rooms.find(z => z !== r.id))?.name || '옆방'} 쪽`, value: fmt.m(o.w), onclick: () => select({ kind: 'open', id: o.id }) })));
  const acts = [r.type !== 'void' && btn(r.type === 'stairs' ? '벽 트기' : has('door') ? '문 하나 더' : '문 달기', () => add('door'), { icon: 'plus' }), ext && !['void', 'lift'].includes(r.type) && btn(has('window') ? '창 하나 더' : '창 달기', () => add('window'), { icon: 'plus' }),
    r.type === 'stairs' && up && !upHas && btn('위층에도 넣기', () => commit('위층 계단', fl => { fl[fi + 1].rooms.push({ ...r, id: r.id + 'u', name: '계단', area: undefined }); }), { icon: 'plus' })].filter(Boolean);
  return h('div.pn', h('p.big', fmt.m2(r.area), h('span', fmt.py(r.area)), h('small', feel(r.area))),
    h('div.two', mm('가로', 'pl-w', r.w, size('E', 'x'), { min: G.MIN }), mm('세로', 'pl-h', r.h, size('S', 'y'), { min: G.MIN }),
      field('이름', { id: 'pl-name', value: r.name, maxlength: 20, onchange: v => ed('방 이름', q => { q.name = v.trim() || ROOM_TYPES[q.type].label; }) }),
      field('쓰임', { id: 'pl-type', value: r.type, options: Object.entries(ROOM_TYPES).map(([v, t]) => [v, t.label]), onchange: v => ed('방 쓰임', (q, fl) => { const old = ROOM_TYPES[q.type].label; if (q.name.startsWith(old)) q.name = G.newName(fl, ROOM_TYPES[v].label); q.type = v; }) })),
    doors.length || acts.length ? h('div.dw', doors.length ? group('문과 창', doors) : null, h('div.row', acts)) : null,
    r.type === 'stairs' && h('p.sub', `같은 자리에 겹친 위아래층 계단은 같이 움직여.${upHas ? '' : up ? ' 지금은 위층에 계단 칸이 없어.' : ''}`),
    r.type === 'lift' && h('p.sub', `승강로야. 모든 층 같은 자리에 있어야 하고 겹친 층끼리 같이 움직여.${up && !upHas ? ' 지금은 위층에 칸이 없어.' : ''} 안쪽 ${fmt.n(LIFT.inner)}mm부터 3인승이 들어가. 바닥 밑으로 ${fmt.n(LIFT.pit)}mm 더 파고, 맨 위층은 바닥에서 ${fmt.n(LIFT.over)}mm 높이가 필요해. 제품마다 다르니 업체 도면으로 확정해.`),
    r.type === 'lift' && h('div.row', store.project.house.floors.length > 1 && !store.project.house.floors.every(q => q.rooms.some(isLift)) && btn('모든 층에 맞추기', () => { const z = addLift(store.project); if (z.ok) commit('엘리베이터 넣기', fl => { fl.splice(0, fl.length, ...z.floors); S.sel = null; }); say(z.ok ? '모든 층에 맞췄어' : z.why); }, { icon: 'plus' }), btn('엘리베이터 빼기', () => { const z = removeLift(store.project); if (z.ok) commit('엘리베이터 빼기', fl => { fl.splice(0, fl.length, ...z.floors); S.sel = null; }); say(z.why); }, { icon: 'trash' })),
    fold('pl-r-more', '더 자세히', field('이웃 방 벽도 같이 밀기', { type: 'checkbox', id: 'pl-push', value: S.push, onchange: v => { S.push = v; } }), h('p.sub', `벽 두께를 뺀 실제 안쪽은 ${fmt.n(I.w)} × ${fmt.n(I.h)}mm. 가구는 이 크기에 맞춰.`),
      h('div.two', mm('왼쪽에서', 'pl-x', r.x, v => commit('방 옮기기', fl => G.moveRoom(fl, fi, r.id, v - r.x, 0, sys))), mm('위에서', 'pl-y', r.y, v => commit('방 옮기기', fl => G.moveRoom(fl, fi, r.id, 0, v - r.y, sys))))),
    h('div.row.end', btn('복제', () => duplicate({ S, commit, stage }, r), { icon: 'copy' }), btn('방 지우기', () => remove({ S, store, commit, select }), { icon: 'trash', kind: 'danger' })), wallMode && h('p.sub', '지금은 벽만 끌 수 있어. 방을 옮기려면 더 보기에서 방 옮기기로 바꿔.'));
}
/** 고른 것 복제 */
export function duplicate({ S, commit, stage }, r) {
  const fi = S.floor; if (r.x !== undefined && r.type) commit('방 복제', fl => { const at = G.freeSpot(fl[fi], r.w, r.h, r), n = G.addRoom(fl, fi, r.type, at, [r.w, r.h]); n.name = G.newName(fl, r.name.replace(/ \d+$/, '')); S.sel = { kind: 'room', id: n.id }; });
  stage.show(S.sel?.id);
}
export function duplicateOpening({ S, store, commit, say }, id) {
  const f = store.derived.floors[S.floor], w = f.walls.find(w => w.openings.some(o => o.id === id)); if (!w) return; const o = w.openings.find(o => o.id === id).src, c = G.slotOn(w, o.w, (w.dir === 'h' ? o.x : o.y) + o.w + 300, store.project.house.floors[S.floor].openings);
  if (c === null) return say('이 벽에 자리가 없어'); const n = { ...G.makeOpening(o, w, c), flip: o.flip }; S.sel = { kind: 'open', id: n.id }; commit(o.style + ' 복제', fl => fl[S.floor].openings.push(n));
}
/** 고른 것 지우기 */
export function remove({ S, commit }) {
  const k = S.sel, fi = S.floor; if (!k || k.kind === 'wall') return; S.sel = null;
  commit(k.kind === 'room' ? '방 지우기' : '문·창 지우기', fl => { if (k.kind === 'room') G.removeRoom(fl, fi, k.id); else fl[fi].openings = fl[fi].openings.filter(o => o.id !== k.id); });
}
function openPanel(ctx, f, w, o) {
  const { S, commit } = ctx, fi = S.floor, ed = (label, fn) => commit(label, fl => fn(fl[fi].openings.find(v => v.id === o.id), fl[fi])), ceil = f.ceiling, hz = o.dir === 'h';
  const nameOf = id => f.rooms.find(r => r.id === id)?.name || '바깥'; let swing = null, slide = /미닫이|중문|미서기/.test(o.style);
  if (w && o.kind === 'door' && !slide) { const s = doorSwing(o, w, f); swing = nameOf(s.into); }
  const between = w ? `${nameOf(w.rooms[0])} | ${nameOf(w.rooms[1])}` : '벽에서 떨어졌어', c = hz ? o.x : o.y;
  const width = v => { v = G.clamp(v, 300, w ? w.len : 6000); commit('문·창 폭', fl => { const q = fl[fi].openings.find(z => z.id === o.id); q.w = v; if (w) { const n = G.slotOn(w, v, c, fl[fi].openings.filter(z => z.id !== o.id)); if (n !== null) hz ? q.x = n : q.y = n; } }); };
  const move = v => commit('문·창 옮기기', fl => { const q = fl[fi].openings.find(z => z.id === o.id), n = G.clamp(w.a + v + o.w / 2, w.a + o.w / 2, w.b - o.w / 2); hz ? q.x = n : q.y = n; });
  return h('div.pn', h('p.sub', between),
    !w && note('fail', '벽 위에 없어. 벽으로 끌어다 놓거나 지워.'),
    h('div.two', field('종류', { id: 'pl-style', value: o.style, options: [...new Set([o.style, ...(G.STYLES[o.kind] || [])])], onchange: v => ed('문·창 종류', q => { q.style = v; }) }),
      mm('폭', 'pl-ow', o.w, width, { min: 300 }), mm('높이', 'pl-oh', o.h, v => ed('문·창 높이', q => { q.h = G.clamp(v, 300, ceil - q.sill); }), { min: 300, max: ceil }),
      o.kind === 'window' && mm('바닥에서 창 아래까지', 'pl-sill', o.sill, v => ed('창 아래 높이', q => { q.sill = G.clamp(v, 0, ceil - 300); q.h = Math.min(q.h, ceil - q.sill); }), { min: 0 })),
    o.kind === 'window' && h('p.sub', `유리 자리 ${fmt.m2(o.w * o.h / 1e6, 2)}. 방 바닥의 10분의 1이 넘어야 채광 기준에 맞아.`),
    w && fold('pl-o-more', '벽에서 자리 잡기', h('div.two', mm(hz ? '왼쪽 벽 끝에서' : '위쪽 벽 끝에서', 'pl-oa', c - o.w / 2 - w.a, move, { step: 50 }), mm(hz ? '오른쪽 벽 끝까지' : '아래쪽 벽 끝까지', 'pl-ob', w.b - c - o.w / 2, v => move(w.len - o.w - v), { step: 50 })), h('div.row', btn('벽 가운데로', () => move((w.len - o.w) / 2)))),
    o.kind === 'door' && w && h('div.swg', h('h3', '여는 방향'), swing && h('p.sub', `${swing} 쪽으로 열려`), h('div.row', btn(slide ? '반대로 밀기' : '손잡이 반대로', () => ed('문 여는 방향', q => { q.flip = (q.flip || 0) ^ 1; })), btn(slide ? '문짝을 반대편 벽으로' : '반대쪽으로 열기', () => ed('문 여는 방향', q => { q.flip = (q.flip || 0) ^ 2; })))),
    h('div.row.end', btn('복제', () => duplicateOpening(ctx, o.id), { icon: 'copy' }), btn('지우기', () => remove({ S, commit }), { icon: 'trash', kind: 'danger' })));
}
function wallPanel({ S, store, commit, stage, redraw }, f, k) {
  const h_ = k.dir === 'h', run = G.wallRun(store.project.house.floors[S.floor], k.dir, k.at, k.a, k.b, k.full), sys = store.project.house.system, inRun = f.walls.filter(w => w.dir === k.dir && Math.abs(w.at - k.at) < 1 && w.a >= k.a - 1 && w.b <= k.b + 1);
  const push = v => { let g = 0; commit('벽 끌기', fl => { g = G.pushWall(fl, S.floor, run, k.at + v, sys); }, { merge: true }); S.sel.at = k.at + g; stage.selectWall({ dir: k.dir, at: k.at, a: k.wa, b: k.wb }, k.full); redraw(); };
  return h('div.pn', h('p.sub', `길이 ${fmt.m(k.b - k.a)}, 두께 ${inRun[0]?.thick || '-'}mm. 이 벽을 밀면 ${run.edges.length}개 방 크기가 같이 바뀌어.`),
    h('div.row', ...(h_ ? [['위로', -100], ['아래로', 100]] : [['왼쪽으로', -100], ['오른쪽으로', 100]]).map(([l, v]) => btn(l + ' 10cm', () => push(v)))),
    h('div.two', run.edges.slice(0, 6).map((e, i) => { const r = f.rooms.find(q => q.id === e.id); return r && mm(`${r.name} ${h_ ? '세로' : '가로'}`, 'pl-wl' + i, h_ ? r.h : r.w, v => push(e.side === 0 ? (h_ ? r.h : r.w) - v : v - (h_ ? r.h : r.w)), { min: G.MIN }); })),
    field('이어진 벽 한 줄을 다 잡기', { type: 'checkbox', id: 'pl-full', value: k.full, onchange: v => { stage.selectWall({ dir: k.dir, at: k.at, a: k.wa, b: k.wb }, v); redraw(); } }));
}
/** 집·가게 목록. 누르면 그림판에서 그 집 방들이 칠해진다 */
function unitBox({ S, store, showUnit }, d) {
  if (!isComplex(store.project)) return null; const units = unitsOf(d), s = unitSummary(units), U = USES[useId(store.project)], line = u => u.kind === 'home' ? `${u.floors.length > 1 ? `${u.floors.length}개 층, ` : ''}${u.beds ? `방 ${u.beds}` : '원룸'}, 욕실 ${u.baths}` : `${u.floors.map(i => i + 1).join('·')}층`;
  return h('section.units', group(U.name, units.filter(u => u.kind !== 'common').map(u => { const e = rid('pl-' + u.id.replace(/\s/g, ''), { title: u.name, sub: line(u), value: fmt.m2(u.area), onclick: () => showUnit(u) }); e.setAttribute('aria-pressed', String(S.unit === u.id)); return e; }), [s.homes.length && `집 ${s.homes.length}채`, s.shops.length && `가게 ${s.shops.length}칸`, `공용 ${fmt.m2(s.commonArea)}`].filter(Boolean).join(', ') + '. 누르면 그림에 칠해져.'));
}
/** 아무것도 안 골랐을 때: 집 요약, 다음에 할 일, 고칠 길 */
function homePanel(ctx, d, f) {
  const { store, setTab, go, make, templates, addFloorHere } = ctx, p = store.project, geo = d.warnings, bad = reviewPlan(p, d).items.filter(v => v.level !== 'tip'), n = bad.length + geo.length, units = isComplex(p), can = d.floors.length < MAX_FLOORS, rooms = d.floors.reduce((s, q) => s + q.rooms.length, 0);
  return h('div.pn', h('p.big', fmt.m2(d.areas.gross), h('span', fmt.py(d.areas.gross)), h('small', units ? `${USES[useId(p)].name}, ${summary(d, p.house)}` : summary(d, p.house))),
    group('다음에 할 일', [rid('pl-tab-review', { title: n ? `고칠 곳 ${n}개 보기` : '이 평면 점검하기', sub: n ? geo[0]?.msg || bad[0].title : '걸리는 곳은 없어. 점수와 공사비도 봐', icon: n ? 'warn' : 'check', onclick: () => setTab('review') }),
      ...(p.meta.sample ? [rid('pl-go-make', { title: '조건으로 만들기', sub: '평수와 방 수만 말해 줘', icon: 'edit', onclick: make }), rid('pl-go-tpl', { title: '견본에서 고르기', sub: '비슷한 집을 불러와서 고쳐', icon: 'folder', onclick: templates })] : [rid('pl-go-3d', { title: '3D로 보기', icon: 'cube', onclick: () => go('model') })])]),
    group('이 집 고치기', [rid('pl-tab-add', { title: '방·문·창 추가', icon: 'plus', onclick: () => setTab('add') }), rid('pl-tab-rooms', { title: units ? '집·가게와 방 목록' : '방 목록', value: `${rooms}칸`, icon: 'menu', onclick: () => setTab('rooms') }), rid('pl-tab-house', { title: '지붕·뼈대·마감', value: p.house.roof.type, icon: 'home', onclick: () => setTab('house') }), rid('pl-up', { title: can ? `${d.floors.length + 1}층 올리기` : '더 못 올리는 까닭', icon: can ? 'plan' : 'info', onclick: addFloorHere })]));
}
/** 그림판에 무엇을 보일지 */
export function viewPanel({ S, store, stage }) {
  const T = [['furniture', '가구'], ['dims', '치수'], ['below', '아래층 비침']].filter(t => t[0] !== 'below' || S.floor > 0), PREF = { furniture: true, dims: true, below: true };
  return h('div.pn', T.map(([k, l]) => field(l, { type: 'checkbox', id: 'pl-v-' + k, value: S.opts[k], onchange: v => { S.opts[k] = v; store.setExt('plan', o => Object.assign(o, S.opts), PREF); stage.draw(); } })), h('div.row', btn('크게', () => stage.zoom(1 / 1.3), { icon: 'plus' }), btn('작게', () => stage.zoom(1.3)), btn('전체 보기', () => stage.fit())));
}
export function roomsPanel(ctx) { const d = ctx.store.derived; return floorPanel(ctx, d, d.floors[ctx.S.floor]); }
function floorPanel({ S, store, commit, select, setTab, removeFloor, showUnit }, d, f) {
  const src = store.project.house.floors[S.floor], many = d.floors.length > 1;
  return h('div.pn', unitBox({ S, store, showUnit }, d), h('p.sub', `${f.name} ${fmt.area(f.area)}. 벽 중심선으로 잰 넓이야.`),
    f.rooms.length ? h('div.rows.rooms', f.rooms.map(r => { const e = rid('pl-r-' + r.id, { title: r.name, value: fmt.m2(r.area), onclick: () => select({ kind: 'room', id: r.id }) }); e.prepend(color(r.type)); return e; })) : note('info', '빈 층이야. 방을 추가해.'),
    h('div.row', btn('방 추가', () => setTab('add'), { icon: 'plus' })),
    fold('pl-fl-more', '층 이름과 높이', h('div.two', field('층 이름', { id: 'pl-fn', value: f.name, maxlength: 12, onchange: v => commit('층 이름', fl => { fl[S.floor].name = v.trim() || `${S.floor + 1}층`; }) }),
      mm('층고(바닥에서 위 바닥까지)', 'pl-fh', src.height, v => commit('층고', fl => { fl[S.floor].height = G.clamp(v, 2300, 6000); }), { min: 2300 }), mm('천장 높이', 'pl-fc', src.ceiling, v => commit('천장 높이', fl => { fl[S.floor].ceiling = G.clamp(v, 1800, fl[S.floor].height - 100); }), { min: 1800 }))),
    many && h('div.row', btn(`${f.name} 지우기`, removeFloor, { icon: 'trash', kind: 'danger' })));
}

/* ---------- 추가 ---------- */
export function addPanel(ctx) { const el = drawPalette(ctx); ctx.S.trace ? el.prepend(ctx.trace.panel()) : el.append(ctx.trace.panel()); return el; }

/* ---------- 집 전체 ---------- */
export const CHOICES = {
  system: [['목구조', '경량목구조', '나무 각재로 뼈대. 빠르고 따뜻해. 소리와 습기에 신경 써야 해'], ['철근콘크리트', '철근콘크리트', '튼튼하고 조용해. 굳는 시간 때문에 공사가 길고 무거워'], ['경량철골', '경량철골(스틸하우스)', '얇은 철재 뼈대. 곧고 벌레 걱정이 적어. 단열을 바깥에 더 둘러야 해'], ['조적', '조적(벽돌)', '벽돌을 쌓는 벽. 지진 보강이 필요해서 요즘 새 집엔 드물어']],
  roof: [['박공', '박공(ㅅ자)', '물이 잘 빠지고 값이 싸. 다락 만들기 좋아'], ['외쪽', '외쪽(한쪽으로 기움)', '태양광에 좋고 모양이 단순해. 높은 쪽 벽이 커져'], ['모임', '모임(네 방향)', '바람에 강하고 벽이 비를 덜 맞아. 꺾이는 곳이 많아 손이 가'], ['평지붕', '평지붕', '옥상을 쓸 수 있어. 방수를 주기적으로 다시 해야 해']],
  foundation: ['매트기초', '줄기초'], ext: ['시멘트사이딩', '스타코', '치장벽돌', '세라믹사이딩', '징크', '석재', '탄화목'], roofing: ['컬러강판', '아스팔트슁글', '리얼징크', '점토기와', '스페니시기와'],
  floor: ['강마루', '원목마루', '강화마루', '포세린타일', '장판'], wall: ['실크벽지', '합지벽지', '친환경페인트'], heating: ['가스보일러 온수난방', '기름보일러 온수난방', '전기보일러 온수난방', '공기열 히트펌프 온수난방', '지열 히트펌프 온수난방']
};
const withCur = (list, cur) => list.includes(cur) ? list : [cur, ...list];
/** 건물 종류. 지금 평면의 집·가게 수로 될 수 있는 것만 고를 수 있다 */
function kindBox({ store, commit, say }, d) {
  const now = useId(store.project), U = USES[now], units = unitsOf(d), why = useGap(units, now);
  return [field('건물 종류', { id: 'pl-use', value: now, options: Object.entries(USES).map(([k, u]) => [k, u.name]), onchange: v => { const no = useGap(units, v); if (no) { say?.(no); document.getElementById('pl-use').value = now; return; } commit('건물 종류', (_, p) => { p.house.use = v; }); } }), h('p.sub', `${U.desc}. 법으로는 ${U.legal}. ${U.sale}.`), now !== 'house' && why && note('warn', why), now === 'house' && why && note('info', `평면에 집이 ${unitSummary(units).homes.length}채, 가게가 ${unitSummary(units).shops.length}칸 있어. 종류를 맞게 바꿔.`)];
}
export function housePanel({ store, commit, flip, say }) {
  const H = store.project.house, d = store.derived, R = H.roof, Fd = H.foundation, Fi = H.finishes, ed = (label, fn) => commit(label, (_, p) => fn(p.house)), top = d.mainRoof;
  const pick = (key, cur, on) => h('div.pick', { role: 'group' }, CHOICES[key].map(([v, l, t]) => h('button', { type: 'button', id: `pl-${key}-${v}`, 'aria-pressed': String(v === cur), onclick: () => v !== cur && on(v) }, h('b', l), h('small', t))));
  const col = (label, id, v, on) => field(label, { type: 'color', id, value: v, onchange: on });
  const box = (id, name, now, ...kids) => fold('pl-h-' + id, h('span.ft', name, h('small', now)), ...kids);
  return h('div.pn.folds', section(store.project, d), box('use', '건물 종류', USES[useId(store.project)].name, kindBox({ store, commit, say }, d)),
    box('roof', '지붕', `${R.type}, ${Fi.roof}`, pick('roof', R.type, v => ed('지붕 모양', q => { q.roof.type = v; if (v !== '평지붕' && !q.roof.pitch) q.roof.pitch = .4; })),
    R.type !== '평지붕' && h('div.two', field('경사', { id: 'pl-pitch', value: R.pitch, options: withCur([.15, .2, .3, .4, .5, .6, .8, 1], R.pitch).map(v => [v, `10칸 가서 ${fmt.n(v * 10, 1)}칸 오름 (${Math.round(Math.atan(v) * 180 / Math.PI)}도)`]), onchange: v => ed('지붕 경사', q => { q.roof.pitch = Number(v); }) }),
      mm('처마(벽 밖으로 나온 길이)', 'pl-over', R.overhang, v => ed('처마', q => { q.roof.overhang = G.clamp(v, 0, 1500); }), { min: 0, max: 1500, hint: R.overhang > 1000 ? '1m 넘는 부분은 건축면적에 들어가' : '600이면 비를 웬만큼 막아' }),
      R.type === '박공' && field('용마루(지붕 꼭대기 선) 방향', { id: 'pl-ridge', value: R.ridge, options: [['x', '가로로 길게'], ['y', '세로로 길게']], onchange: v => ed('용마루 방향', q => { q.roof.ridge = v; }) }),
      R.type === '외쪽' && field('낮은 쪽', { id: 'pl-low', value: R.low, options: [['N', '도면 위'], ['S', '도면 아래'], ['E', '도면 오른쪽'], ['W', '도면 왼쪽']], onchange: v => ed('지붕 낮은 쪽', q => { q.roof.low = v; }) })),
    h('p.sub', `지붕 넓이 ${fmt.m2(d.q.roofArea)}. 집 꼭대기 높이 ${fmt.m(top ? top.z0 + top.rise : d.areas.height)}.`)),
    box('sys', '뼈대', H.system, pick('system', H.system, v => ed('구조', q => { q.system = v; })), h('p.sub', '구조를 바꾸면 벽 두께가 달라져서 방 안쪽 크기도 바뀌어.')),
    box('base', '기초', Fd.type, h('div.two', field('방식', { id: 'pl-ft', value: Fd.type, options: withCur(CHOICES.foundation, Fd.type), onchange: v => ed('기초', q => { q.foundation.type = v; }) }), mm('땅에서 1층 바닥까지', 'pl-fh2', Fd.height, v => ed('기초 높이', q => { q.foundation.height = G.clamp(v, 100, 1500); }), { min: 100 }),
      mm('땅속 깊이', 'pl-fd', Fd.depth, v => ed('기초 깊이', q => { q.foundation.depth = G.clamp(v, 300, 2000); }), { min: 300 }), mm('기초판 두께', 'pl-fk', Fd.thick, v => ed('기초 두께', q => { q.foundation.thick = G.clamp(v, 150, 800); }), { min: 150 })),
    h('p.sub', '깊이는 땅이 어는 깊이보다 깊어야 해. 두께와 철근은 구조 전문가가 정해. 여기 숫자는 기준값이야.')),
    box('ext', '바깥 마감', Fi.ext, h('div.two', field('벽', { id: 'pl-ex', value: Fi.ext, options: withCur(CHOICES.ext, Fi.ext), onchange: v => ed('외벽 마감', q => { q.finishes.ext = v; }) }), col('벽 색', 'pl-exc', Fi.extColor, v => ed('외벽 색', q => { q.finishes.extColor = v; })),
      field('지붕', { id: 'pl-rf', value: Fi.roof, options: withCur(CHOICES.roofing, Fi.roof), onchange: v => ed('지붕 마감', q => { q.finishes.roof = v; }) }), col('지붕 색', 'pl-rfc', Fi.roofColor, v => ed('지붕 색', q => { q.finishes.roofColor = v; })))),
    box('in', '안쪽 마감과 난방', `${Fi.floor}, ${Fi.wall}`, h('div.two', field('바닥', { id: 'pl-fl', value: Fi.floor, options: withCur(CHOICES.floor, Fi.floor), onchange: v => ed('바닥 마감', q => { q.finishes.floor = v; }) }), field('벽', { id: 'pl-wa', value: Fi.wall, options: withCur(CHOICES.wall, Fi.wall), onchange: v => ed('벽 마감', q => { q.finishes.wall = v; }) }),
      field('난방', { id: 'pl-ht', value: Fi.heating, options: withCur(CHOICES.heating, Fi.heating), onchange: v => ed('난방', q => { q.finishes.heating = v; }) }))),
    box('tall', '층 높이', H.floors.map(f => fmt.m(f.height)).join(', '), H.floors.map((f, i) => h('div.two', mm(`${f.name} 층고`, 'pl-hh' + i, f.height, v => ed('층고', q => { q.floors[i].height = G.clamp(v, 2300, 6000); })), mm(`${f.name} 천장`, 'pl-hc' + i, f.ceiling, v => ed('천장 높이', q => { q.floors[i].ceiling = G.clamp(v, 1800, q.floors[i].height - 100); }))))),
    box('flip', '통째로 뒤집기', '좌우, 위아래, 90도', h('div.row', btn('좌우', () => flip('x')), btn('위아래', () => flip('y')), btn('90도 돌리기', () => flip('r'))), h('p.sub', '방, 문, 창, 문 여는 방향까지 같이 뒤집혀. 거실을 남쪽으로 보낼 때 써.')));
}
/** 높이 감 잡는 단면 그림 */
function section(p, d) {
  const b = d.mainRoof?.bbox, wrap = h('div.sect'); if (!b) return wrap; const R0 = d.mainRoof, hz = R0.type === '외쪽' ? !'NS'.includes(p.house.roof.low) : p.house.roof.ridge === 'y' || R0.type === '모임', W = hz ? b.w : b.h, ov = R0.overhang, top = R0.z0 + R0.rise, x0 = -ov - 2600, w = W + 2 * ov + 6400, hgt = top + 1700, y = z => top + 500 - z, u = w / 300;
  const at = t => R0.type === '평지붕' ? R0.z0 + 600 : hz ? R0.zAt(b.x + t, b.y + b.h / 2) : R0.zAt(b.x + b.w / 2, b.y + t), pts = R0.type === '평지붕' ? [[0, R0.z0 + 600], [W, R0.z0 + 600]] : R0.type === '외쪽' ? [[-ov, at(-ov)], [W + ov, at(W + ov)]] : R0.type === '모임' && b.w > b.h ? [[-ov, at(-ov)], [b.h / 2, top], [W - b.h / 2, top], [W + ov, at(W + ov)]] : [[-ov, at(-ov)], [W / 2, top], [W + ov, at(W + ov)]];
  const ln = (a, c, w2 = 1, col = 'var(--ink)') => `<line x1="${a[0]}" y1="${y(a[1])}" x2="${c[0]}" y2="${y(c[1])}" stroke="${col}" stroke-width="${w2 * u}"/>`, tx = (x, z, s, anchor = 'start') => `<text x="${x}" y="${y(z)}" font-size="${12.5 * u}" text-anchor="${anchor}" fill="var(--ink)">${s}</text>`;
  let s = ln([x0, 0], [x0 + w, 0], 1.5, 'var(--mute)') + `<rect x="0" y="${y(p.house.foundation.height)}" width="${W}" height="${p.house.foundation.height}" fill="var(--line)"/>`;
  for (const f of d.floors) s += `<rect x="0" y="${y(f.z1)}" width="${W}" height="${f.z1 - f.z0}" fill="var(--pinkbg)" stroke="var(--ink)" stroke-width="${1.4 * u}"/>` + ln([0, f.z0 + f.ceiling], [W, f.z0 + f.ceiling], .6, 'var(--mute)') + tx(W / 2, f.z0 + f.ceiling / 2 - 120, `층고 ${fmt.m(f.height)}`, 'middle');
  s += `<polyline points="${pts.map(q => `${q[0]},${y(q[1])}`).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="${3 * u}"/>`; const px = W + ov + 900; s += ln([px, 0], [px, top], .8, 'var(--blue)') + ln([px - 200, top], [px + 200, top], .8, 'var(--blue)') + tx(px + 6 * u, top / 2, fmt.n(top / 1000, 1) + 'm') + tx(x0 + 4 * u, 0 + 5 * u, '땅') ;
  wrap.innerHTML = `<svg viewBox="${x0} 0 ${w} ${hgt}" role="img" aria-label="집 높이 단면">${s}</svg>`; return wrap;
}
