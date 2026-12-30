// 매뉴얼과 현장 모드가 같이 쓰는 조각: 검측 한 줄, 안내 그림
import { h, badge } from '../core/ui.js';
import { when } from './logic.js';

/** svg는 data/manual-svg-*.js 에 직접 그린 고정 문자열만 들어온다 */
export const figure = svg => svg ? h('div.b-fig', { html: svg }) : null;

const word = { pass: '합격', fail: '불합격' };
/** onMark(key,'pass'|'fail'), onMemo(key,글) */
export function inspectRow(q, rec = {}, onMark, onMemo) {
  const b = (r, l) => h('button.' + r, { type: 'button', dataset: { r }, 'aria-pressed': String(rec?.r === r), onclick: () => onMark(q.key, r) }, l), past = rec?.r ? (rec.log || []).slice(0, -1) : rec?.log || [];
  return h('div.b-q' + (rec?.r ? '.' + rec.r : ''), { dataset: { key: q.key }, tabIndex: -1, role: 'group', 'aria-label': q.q },
    h('div.t', h('b', q.q, q.critical && [' ', badge('warn', '필수')]), h('p', q.how), h('p.ps', '합격: ' + q.pass)),
    h('div.r', h('div.pf', b('pass', '합격'), b('fail', '불합격')), rec?.at && h('small', when(rec.at)), past.length > 0 && h('small', '전에 ' + past.map(l => `${when(l.at)} ${word[l.r]}`).join(', '))),
    h('input.memo', { type: 'text', value: rec?.memo || '', placeholder: rec?.r === 'fail' ? '뭐가 틀렸고 누가 언제 고치나' : '잰 값이나 메모', 'aria-label': q.q + ' 메모', onchange: e => onMemo(q.key, e.target.value.trim()) }));
}
