// 추가 팔레트: 방은 누르면 빈자리에 붙고(마우스는 끌어다 놓기도 됨), 문·창은 고른 뒤 벽을 누른다.
import { ROOM_TYPES } from '../core/model.js';
import { isComplex } from '../data/uses.js';
import { h, btn, more, segmented, fmt } from '../core/ui.js';
import { ROOM_SIZE, OPENINGS, freeSpot, addRoom, autoDoor, findRoom, overlap } from './geom.js';
import { addLift, removeLift } from './lift.js';
import { hasLift, isLift, LIFT } from '../engine/lift.js';
const ORDER = ['living', 'kitchen', 'master', 'bed', 'bath', 'entry', 'hall', 'utility', 'dress', 'stairs', 'lift', 'study', 'storage', 'boiler', 'void', 'etc'], BUILD = ['shop', 'office', 'core']; // 가게·사무실·공용 복도는 단독주택이 아닐 때만
const GLYPH = { front: 'M2 20h20M5 20V4h11v16M13 12h.01', hinged: 'M3 20h3M18 20h3M6 20V6M6 6a12 12 0 0 1 12 14', slide: 'M3 18h18M3 14h10M11 10h10', mid: 'M3 17h7M8 13h7M13 9h8', open: 'M3 8v8M21 8v8M6 12h3M11 12h3M16 12h2', big: 'M3 4h18v16H3zM12 4v16', slidewin: 'M3 7h18v11H3zM12 7v11', project: 'M6 5h12v14H6zM6 19L18 12M6 5l12 7', fix: 'M5 4h14v16H5z' };
const glyph = k => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('ic'); s.innerHTML = `<path d="${GLYPH[k]}"/>`; return s; };
export function drawPalette({ S, store, commit, stage, redraw, say, reveal }) {
  const add = type => { S.mode = 'select'; const fi = S.floor, [w, hh] = ROOM_SIZE[type], f = store.project.house.floors[fi], sel = S.sel?.kind === 'room' && findRoom(f, S.sel.id);
    if (type === 'stairs' && fi > 0) { const lo = store.project.house.floors[fi - 1].rooms.find(r => r.type === 'stairs'); if (lo && !f.rooms.some(r => r.x === lo.x && r.y === lo.y)) { commit('계단 추가', fl => { S.sel = { kind: 'room', id: addRoom(fl, fi, type, lo, [lo.w, lo.h]).id }; }); say('아래층 계단 바로 위에 놓았어'); return reveal(); } }
    if (type === 'lift') { const lo = store.project.house.floors.flatMap(v => v.rooms).find(isLift), here = f.rooms.some(isLift); if (here) return say('이 층에는 벌써 있어'); if (lo && f.rooms.some(r => overlap(r, lo))) return say(`다른 층 엘리베이터 자리에 ${f.rooms.find(r => overlap(r, lo)).name}이 있어. 그 방을 비키거나 아래 자동으로 넣기를 눌러`);
      if (lo) { commit('엘리베이터 추가', fl => { const r = addRoom(fl, fi, type, lo, [lo.w, lo.h]), o = autoDoor(fl[fi], r.id, store.project.house.system); r.name = lo.name; if (o) fl[fi].openings.push(o); S.sel = { kind: 'room', id: r.id }; }); say('다른 층 엘리베이터와 같은 자리에 놓았어'); return reveal(); } }
    const at = freeSpot(f, w, hh, sel || stage.center()); commit(ROOM_TYPES[type].label + ' 추가', fl => { S.sel = { kind: 'room', id: addRoom(fl, fi, type, at).id }; }); say(`${ROOM_TYPES[type].label} 추가. 끌어서 옮겨`); reveal(true); };
  /** 마우스로 끌어다 놓기 */
  const lift = type => e => { if (e.pointerType !== 'mouse' || e.button) return; const sx = e.clientX, sy = e.clientY, el = e.currentTarget; let on = false;
    const mv = q => { if (!on && Math.hypot(q.clientX - sx, q.clientY - sy) > 8) { on = true; S.mode = 'select'; S.place = { what: 'room', type }; } if (on) stage.ghostAt(q); };
    const end = q => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); if (!on) return; el.dataset.skip = '1'; setTimeout(() => delete el.dataset.skip, 50); if (stage.ghostAt(q)) stage.dropAt(q); else stage.cancel(); S.place = null; redraw(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', end); };
  const place = p => { S.mode = 'select'; const same = S.place?.preset?.key === p.key; S.place = same ? null : { what: 'opening', preset: p }; S.sel = null; if (!same) reveal(); redraw(); };
  const open = (S.addKind ||= 'room') === 'open';
  return h('div.pn', segmented([['room', '방'], ['open', '문과 창']], S.addKind, v => { S.addKind = v; S.place = null; stage.cancel(); redraw(); }, '무엇을 추가할까'),
    h('p.sub', open ? '고른 다음 그림에서 벽을 눌러.' : matchMedia('(pointer:coarse)').matches ? '누르면 빈자리에 붙어.' : '누르면 빈자리에 붙어. 그림으로 끌어다 놓아도 돼.'),
    open ? h('div.chips', OPENINGS.map(p => h('button.chip', { type: 'button', dataset: { open: p.key }, 'aria-pressed': String(S.place?.preset?.key === p.key), onclick: () => place(p) }, glyph(p.key), h('span', p.label, h('small', p.ext ? '바깥벽에만' : `폭 ${fmt.n(p.w / 1000, 1)}m`)))))
      : h('div.chips', (isComplex(store.project) ? [...BUILD, ...ORDER] : ORDER).map(t => { const [w, hh] = ROOM_SIZE[t]; return h('button.chip', { type: 'button', dataset: { room: t }, onpointerdown: lift(t), onclick: e => { if (!e.currentTarget.dataset.skip) add(t); } }, h('i.sw', { style: { background: ROOM_TYPES[t].color } }), h('span', ROOM_TYPES[t].label, h('small', `${fmt.n(w / 1000, 1)}×${fmt.n(hh / 1000, 1)}m`))); })),
    !open && Object.assign(more('엘리베이터', liftBox({ S, store, commit, redraw, say, reveal })), { id: 'pl-lift' }));
}
/** 엘리베이터 자동으로 넣기·빼기 */
function liftBox({ S, store, commit, redraw, say, reveal }) {
  const p = store.project, n = p.house.floors.length, has = hasLift(p), all = has && p.house.floors.every(f => f.rooms.some(isLift));
  const put = r => { if (!r.ok) { S.liftMsg = r.why; return redraw(); } S.liftMsg = r.why; commit(r.id ? '엘리베이터 넣기' : '엘리베이터 빼기', fl => { fl.splice(0, fl.length, ...r.floors); const m = r.id && fl[S.floor]?.rooms.find(isLift); S.sel = m ? { kind: 'room', id: m.id } : null; }); say(r.id ? '모든 층에 엘리베이터를 넣었어' : '엘리베이터를 뺐어'); if (r.id) reveal(); };
  return h('div.pn', h('p.sub', n < 2 ? '1층집에는 필요 없어. 2층부터 올리면 넣을 수 있어.' : `모든 층 같은 자리에 ${LIFT.people}인승(${LIFT.kg}kg) 승강로를 놓고 문까지 달아. 계단·복도 옆을 먼저 찾고, 없으면 집 바깥에 붙여.`),
    n > 1 && h('div.row', !all && btn(has ? '나머지 층에도 맞추기' : '엘리베이터 자동으로 넣기', () => put(addLift(p)), { icon: 'plus' }), has && btn('엘리베이터 빼기', () => put(removeLift(p)), { icon: 'trash' })), n > 1 && S.liftMsg && h('p.sub', { role: 'status' }, S.liftMsg));
}
