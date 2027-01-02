// 비용·시공 화면들이 같이 쓰는 안쪽 화면 넘기기. 첫 화면에서 줄을 누르면 안쪽으로, 뒤로 가기(브라우저·휴대폰 단추 포함)로 첫 화면으로 돌아온다.
import { h, icon, more, modal, pageHead } from '../core/ui.js';

/** pages(['home','loan',…], draw) → {cur, home, to(id), stop()}. 첫 번째가 첫 화면. draw()는 cur를 보고 그린다 */
export function pages(ids, draw) {
  const home = ids[0], hash = location.hash, saved = () => ids.includes(history.state?.page) ? history.state.page : home;
  let cur = saved(), y = 0, t = 0;
  // 화면이 처음 뜰 때만 떠오르는 움직임을 쓴다. 값을 고쳐 다시 그릴 때마다 깜빡이지 않게
  const view = () => document.querySelector('main .view, main.view, .view'), calm = () => { view()?.classList.remove('still'); clearTimeout(t); t = setTimeout(() => view()?.classList.add('still'), 700); };
  function show(id) {
    if (cur === home) y = scrollY; cur = id;
    document.querySelectorAll('dialog.modal[open]').forEach(d => d.dispatchEvent(new Event('cancel', { cancelable: true })));
    calm(); draw(); scrollTo(0, id === home ? y : 0);
    if (id !== home) document.querySelector('.view h1')?.focus({ preventScroll: true });
  }
  function to(id) {
    if (id === cur) return;
    if (id === home && saved() !== home) return history.back(); // 쌓인 기록을 되감아야 휴대폰 뒤로 가기와 어긋나지 않는다
    try { history[cur === home ? 'pushState' : 'replaceState']({ page: id }, ''); } catch (e) { console.warn('뒤로 가기 기록 못 남김', e); }
    show(id);
  }
  const pop = () => { if (location.hash === hash && saved() !== cur) show(saved()); };
  const tab = e => { const a = e.target.closest?.('a[href]'); if (a && !a.closest('.view') && a.getAttribute('href') === hash && cur !== home) { e.preventDefault(); to(home); } }; // 지금 있는 탭을 다시 누르면 첫 화면으로
  addEventListener('popstate', pop); document.addEventListener('click', tab); calm();
  return { get cur() { return cur; }, home, to, stop: () => { clearTimeout(t); removeEventListener('popstate', pop); document.removeEventListener('click', tab); } };
}

/** 안쪽 화면 머리: 뒤로 단추 + 큰 제목 */
export function innerHead(nav, back, title, lead, ...actions) {
  const head = pageHead(title, lead, ...actions); head.querySelector('h1').tabIndex = -1;
  return h('div.inhead', h('button.back', { type: 'button', onclick: () => nav.to(nav.home) }, icon('left', 20), back), head);
}

/** more() 와 같지만 다시 그려도 열린 채로 남는다. memo = 열린 것을 적어 둘 Set */
export function fold(memo, key, title, ...kids) {
  const el = more(title, ...kids); el.open = memo.has(key); el.dataset.key = key;
  el.addEventListener('toggle', () => el.open ? memo.add(key) : memo.delete(key)); return el;
}

/** 값 하나 고치는 창 → 저장을 누르면 true */
export const ask = (title, body, ok = '저장') => modal({ title, body, actions: [{ label: '취소', value: null }, { label: ok, value: true, kind: 'primary' }] });

/** 왼쪽 동그라미로 체크하고, 나머지를 누르면 창이 열리는 한 줄 */
export function checkRow({ title, sub, value, checked, disabled, label, oncheck, onclick, side, cls = '', key }) {
  const box = h('input', { type: 'checkbox', checked: !!checked, disabled, 'aria-label': label || title, onchange: e => oncheck(e.target.checked) });
  return h('div.r.ck' + (checked ? '.on' : '') + cls, { dataset: key ? { key } : {} }, h('label.ck-b', box), h('button.ck-o', { type: 'button', onclick }, h('span.r-t', h('b', title), sub && h('small', sub)), value != null && value !== '' && h('span.r-v', value), !side && icon('chev', 16)), side);
}
