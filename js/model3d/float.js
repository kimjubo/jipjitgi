// 3D와 동네에서 보기가 같이 쓰는 떠 있는 설정 패널. 넓은 화면은 오른쪽, 휴대폰은 아래 시트. 모양은 css/float.css
import { h, btn } from '../core/ui.js';

/** pages = { 이름: { title, body() → 노드들, up: 돌아갈 쪽 } }. 첫 쪽은 root */
export function floatPanel(root, { label = '보기 설정', pages, onchange }) {
  const back = btn('', () => open(pages[page].up || 'root'), { icon: 'back', kind: 'ghost', title: '뒤로' }), title = h('h2', { tabIndex: -1 }), body = h('div.fp-b');
  const el = h('aside.fpanel', { hidden: true, 'aria-label': label }, h('header', back, title, btn('', () => close(), { icon: 'x', title: '닫기' })), body);
  let page = 'root', from = null;
  function draw() { // 같은 쪽을 다시 그릴 때는 스크롤과 초점을 지킨다
    if (el.hidden) return; const id = document.activeElement?.id, top = body.scrollTop, P = pages[page];
    title.textContent = P.title; back.hidden = page === 'root'; body.replaceChildren(...[P.body()].flat(9).filter(Boolean)); body.scrollTop = top; if (id && body.querySelector('#' + CSS.escape(id))) document.getElementById(id).focus({ preventScroll: true });
  }
  function open(name = 'root') { const was = el.hidden, turn = name !== page || was; if (was) from = document.activeElement; page = name; el.hidden = false; root.classList.add('open'); draw(); if (turn) { body.scrollTop = 0; title.focus({ preventScroll: true }); } if (was) onchange?.(true); }
  function close() { if (el.hidden) return; el.hidden = true; page = 'root'; root.classList.remove('open'); onchange?.(false); (from?.isConnected ? from : root.querySelector('.setb'))?.focus?.({ preventScroll: true }); }
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); page === 'root' ? close() : open(pages[page].up || 'root'); } });
  return { el, draw, open, close, toggle: () => el.hidden ? open() : close(), get on() { return !el.hidden; }, get page() { return page; } };
}
/** 값이 바로 보이는 밀대. on=움직이는 동안, done=손을 뗐을 때 */
export function slider(label, value, { min, max, step, id, say, on, done }) {
  const out = h('output', say(value)), i = h('input', { type: 'range', id, oninput: () => { out.textContent = say(+i.value); on(+i.value); }, onchange: () => done?.() });
  i.setAttribute('type', 'range'); Object.assign(i, { min, max, step }); i.value = value; const el = h('div.rng', h('label', { htmlFor: id }, label, out), i); el.say = t => { out.textContent = t; }; return el;
}
/** 묶음 안에 그냥 넣는 칸(스위치·밀대·입력) */
export const cell = (...kids) => h('div.cell', kids);
