// 참고 점수와 휠체어 점검을 보여주는 조각. 점검 판과 '조건으로 만들기' 창이 같이 쓴다.
import { h, btn, badge, icon } from '../core/ui.js';
import { SCORE_NOTE } from './score.js';
import { WHEEL_NOTE } from './wheel.js';
/** 다섯 갈래 막대 */
export const scoreBars = s => h('ul.sc', s.parts.map(p => h('li', h('span', p.name), h('i', { 'aria-hidden': 'true' }, h('b', { style: { width: p.score / p.max * 100 + '%' } })), h('em', `${p.score}/${p.max}`))));
/** 왜 그 점수인지. 깎인 까닭이 먼저 */
export const scoreWhy = s => h('div.scw', s.parts.map(p => h('div', h('h4', `${p.name} ${p.score}/${p.max}`), h('ul', p.bad.map(t => h('li', icon('warn', 16), t)), p.good.map(t => h('li.ok', icon('check', 16), t))))));
export const scoreBox = s => h('details.more.fold', { id: 'pl-score' }, h('summary', '참고 점수', h('b.end', `${s.total}/100`), icon('chev', 16)), h('div.more-b', h('p.sub', SCORE_NOTE), scoreBars(s), scoreWhy(s)));
/** onFix(item), onFind(item) */
export function wheelBox(items, { onFix, onFind }) {
  const bad = items.filter(i => i.status === 'fail' || i.status === 'warn').length, T = { ok: '통과', warn: '모자람', fail: '걸림', info: '확인' };
  return h('details.more.fold', { id: 'pl-wheel' }, h('summary', '휠체어 점검', h('b.end', bad ? `${bad}곳 모자라` : '통과'), icon('chev', 16)), h('div.more-b', h('ul.rv', items.map(i => h('li', h('div.rvh', badge(i.status, T[i.status]), h('b', i.title)), h('p', `${i.value} (기준 ${i.limit})`), h('p.sub', i.msg),
    h('div.row', i.ids.length ? btn('어디야', () => onFind(i), { icon: 'search' }) : null, i.fix && btn(i.fix.label, () => onFix(i)))))), h('p.sub', WHEEL_NOTE)));
}
