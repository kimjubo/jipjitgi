// 만든 안들을 그림판 위에 띠로 남긴다. 누르면 그 안으로 바꾼다. 저장·바꾸기는 drafts.js
import { h, btn, fmt } from '../core/ui.js';
import { NONE, use, touched, current, picture } from './drafts.js';
/** → {el, stop()} */
export function draftStrip({ S, store, stage, say, redraw }) {
  const el = h('div.drafts', { role: 'group', 'aria-label': '만든 안' }), pics = new WeakMap(); let timer = 0, was = store.project.house.draft;
  function draw() {
    const o = store.ext('drafts', NONE), hid = el.hidden; el.hidden = !o.list.length; if (el.isConnected && hid !== el.hidden) setTimeout(() => stage.fit(), 0); if (el.hidden) return el.replaceChildren(); const cur = current(store), moved = cur >= 0 && touched(store), act = [...el.children].indexOf(document.activeElement);
    el.replaceChildren(...o.list.map((v, i) => { let pic = pics.get(v.house); if (!pic) pics.set(v.house, pic = picture(v.house, store.project.site).el.outerHTML); return h('button', { type: 'button', 'aria-pressed': String(i === cur), title: v.miss?.join('. ') || null, onclick: () => pick(i) }, h('span', { html: pic, 'aria-hidden': 'true' }), h('span.df-t', h('b', v.name + (i === cur && moved ? ' 고침' : '')), h('span', `${v.score}점, ${fmt.m2(v.area)}`))); }), btn('', () => { store.setExt('drafts', e => { e.list = []; }, NONE); say('안을 치웠어. 지금 집은 그대로야'); }, { icon: 'x', kind: 'ghost', title: '만든 안 치우기' }));
    if (act >= 0) el.children[act]?.focus({ preventScroll: true });
  }
  function pick(i) {
    const v = store.ext('drafts', NONE).list[i]; if (i === current(store) && !touched(store)) return say(`지금 ${v.name}이야`); S.sel = null; S.place = null; S.ghost = null; S.floor = 0;
    const lost = use(store, i); redraw(); say(`${v.name}으로 바꿨어. ${lost ? '손으로 고친 건 위쪽 되돌리기로 살릴 수 있어' : '되돌리기로 전 안을 살릴 수 있어'}`);
  }
  const off = store.subscribe(p => { if (p.house.draft !== was) { was = p.house.draft; stage.fit(); } clearTimeout(timer); timer = setTimeout(draw, 0); }); draw(); return { el, stop() { off(); clearTimeout(timer); } };
}
