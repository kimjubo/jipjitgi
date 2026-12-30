// 예산 화면 공용 부품: 금액 입력, 막대 줄
import { h } from '../core/ui.js';
export const digits = v => { const s = String(v ?? '').replace(/[^\d]/g, ''); return s === '' ? null : Math.min(+s, 1e12); };
const comma = v => v == null || v === '' ? '' : Number(v).toLocaleString('ko-KR');
/** 천 단위 쉼표가 붙는 원 입력. on(숫자|null) */
export function moneyInput(id, label, value, on, { placeholder = '', unit = 1, disabled } = {}) {
  const el = h('input.num', { id, type: 'text', inputMode: 'numeric', value: value == null ? '' : comma(Math.round(value / unit)), placeholder, disabled, 'aria-label': label });
  el.addEventListener('change', () => { const v = digits(el.value); el.value = comma(v); on(v == null ? null : v * unit); }); return el;
}
export const moneyField = (id, label, value, on, { suffix = '만원', unit = 1e4, hint } = {}) => h('div.field', h('label', { htmlFor: id }, label), h('div.ctl', moneyInput(id, label, value, on, { unit }), h('span.suf', suffix)), hint && h('small', hint));
/** 가로 막대. 값은 옆에 글자로 항상 같이 쓴다 */
export const bar = (value, max, cls = '') => h('span.b-track', { 'aria-hidden': 'true' }, h('span.b-fill' + (cls ? '.' + cls : ''), { style: { width: (max > 0 ? Math.max(.4, Math.min(100, value / max * 100)) : 0) + '%' } }));
export const spentBy = ledger => ledger.reduce((o, r) => (o[r.stage] = (o[r.stage] || 0) + r.amount, o), {});
/** 예산 줄 목록(부가세를 각 줄에 넣은 금액). 합 = 총액 */
export const budgetRows = cost => cost.groups.filter(g => g.id !== 'vat');
