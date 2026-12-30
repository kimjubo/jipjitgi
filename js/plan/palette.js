// 추가 팔레트: 방은 누르면 빈자리에 붙고(마우스는 끌어다 놓기도 됨), 문·창은 고른 뒤 벽을 누른다.
import { ROOM_TYPES } from '../core/model.js';
import { h, btn, fmt } from '../core/ui.js';
import { ROOM_SIZE, OPENINGS, freeSpot, addRoom, findRoom } from './geom.js';
const ORDER = ['living', 'kitchen', 'master', 'bed', 'bath', 'entry', 'hall', 'utility', 'dress', 'stairs', 'study', 'storage', 'boiler', 'void', 'etc'];
const GLYPH = { front: 'M2 20h20M5 20V4h11v16M13 12h.01', hinged: 'M3 20h3M18 20h3M6 20V6M6 6a12 12 0 0 1 12 14', slide: 'M3 18h18M3 14h10M11 10h10', mid: 'M3 17h7M8 13h7M13 9h8', open: 'M3 8v8M21 8v8M6 12h3M11 12h3M16 12h2', big: 'M3 4h18v16H3zM12 4v16', slidewin: 'M3 7h18v11H3zM12 7v11', project: 'M6 5h12v14H6zM6 19L18 12M6 5l12 7', fix: 'M5 4h14v16H5z' };
const glyph = k => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('ic'); s.innerHTML = `<path d="${GLYPH[k]}"/>`; return s; };
export function drawPalette({ S, store, commit, stage, redraw, say, reveal }) {
  const add = type => { S.mode = 'select'; const fi = S.floor, [w, hh] = ROOM_SIZE[type], f = store.project.house.floors[fi], sel = S.sel?.kind === 'room' && findRoom(f, S.sel.id);
    if (type === 'stairs' && fi > 0) { const lo = store.project.house.floors[fi - 1].rooms.find(r => r.type === 'stairs'); if (lo && !f.rooms.some(r => r.x === lo.x && r.y === lo.y)) { commit('계단 추가', fl => { S.sel = { kind: 'room', id: addRoom(fl, fi, type, lo, [lo.w, lo.h]).id }; }); say('아래층 계단 바로 위에 놓았어'); return reveal(); } }
    const at = freeSpot(f, w, hh, sel || stage.center()); commit(ROOM_TYPES[type].label + ' 추가', fl => { S.sel = { kind: 'room', id: addRoom(fl, fi, type, at).id }; }); say(`${ROOM_TYPES[type].label} 추가. 끌어서 옮겨`); reveal(true); };
  /** 마우스로 끌어다 놓기 */
  const lift = type => e => { if (e.pointerType !== 'mouse' || e.button) return; const sx = e.clientX, sy = e.clientY, el = e.currentTarget; let on = false;
    const mv = q => { if (!on && Math.hypot(q.clientX - sx, q.clientY - sy) > 8) { on = true; S.mode = 'select'; S.place = { what: 'room', type }; } if (on) stage.ghostAt(q); };
    const end = q => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); if (!on) return; el.dataset.skip = '1'; setTimeout(() => delete el.dataset.skip, 50); if (stage.ghostAt(q)) stage.dropAt(q); else stage.cancel(); S.place = null; redraw(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', end); };
  const place = p => { S.mode = 'select'; const same = S.place?.preset?.key === p.key; S.place = same ? null : { what: 'opening', preset: p }; S.sel = null; if (!same) reveal(); redraw(); };
  return h('div.pn', h('h3', '방'), h('p.sub', '누르면 빈자리에 붙어. 마우스로는 그림판까지 끌어다 놓아도 돼.'),
    h('div.chips', ORDER.map(t => { const [w, hh] = ROOM_SIZE[t]; return h('button.chip', { type: 'button', dataset: { room: t }, onpointerdown: lift(t), onclick: e => { if (!e.currentTarget.dataset.skip) add(t); } }, h('i.sw', { style: { background: ROOM_TYPES[t].color } }), h('span', ROOM_TYPES[t].label, h('small', `${fmt.n(w / 1000, 1)}×${fmt.n(hh / 1000, 1)}m`))); })),
    h('h3', '문과 창'), h('p.sub', '고른 다음 그림판에서 벽을 눌러.'),
    h('div.chips', OPENINGS.map(p => h('button.chip', { type: 'button', dataset: { open: p.key }, 'aria-pressed': String(S.place?.preset?.key === p.key), onclick: () => place(p) }, glyph(p.key), h('span', p.label, h('small', p.ext ? '바깥벽에만' : `폭 ${fmt.n(p.w / 1000, 1)}m`))))),
    S.place && h('div.row', btn('놓기 그만', () => { S.place = null; stage.cancel(); redraw(); }, { icon: 'x' })));
}
