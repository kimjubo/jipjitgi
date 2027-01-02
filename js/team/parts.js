// 업체 화면 공용 부품: 접는 칸(다시 그려도 펼친 상태 유지), 맨 위 답 상자
import { h, more } from '../core/ui.js';
export function fold(s, id, title, ...kids) { const o = s.ui.folds ||= {}, d = more(title, ...kids); d.open = !!o[id]; d.addEventListener('toggle', () => { o[id] = d.open; }); return d; }
/** 맨 위 답 하나. facts=[[이름, 값]] */
export const hero = ({ k, title, text, facts = [], actions }) => h('section.t-now', k && h('p.k', k), h('h2', title), text && h('p', text), facts.length > 0 && h('dl', facts.filter(f => f && f[1]).map(([a, b]) => h('div', h('dt', a), h('dd', b)))), actions && h('div.row', actions));
