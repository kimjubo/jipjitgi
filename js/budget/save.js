// 줄이기 탭: 바꾸면 얼마인지 실제로 다시 계산해서 보여준다
import { h, btn, field, note, fmt, confirmBox, toast } from '../core/ui.js';
import { runOptions, laterItems, keepRows } from './options.js';

export function saveTab(s) {
  const { ui, cost, b } = s, key = s.project, all = ui.optKey === key ? ui.opts : (ui.optKey = key, ui.opts = runOptions(s.project)), groups = [...new Set(all.map(o => o.group))];
  const signed = v => Math.abs(v) < 5000 ? '차이 없음' : v < 0 ? `${fmt.man(-v)} 절약` : `${fmt.man(v)} 더 듦`;
  const apply = async o => { if (!await confirmBox(o.name, `${signed(o.diff)}. ${o.note}. 평면·도면·물량이 같이 바뀌어. 위쪽 되돌리기로 취소할 수 있어.`, '내 집에 넣기')) return; s.store.update(p => { o.change(p); }, o.name); toast('바꿨어. 되돌리기로 취소 가능'); };
  const opt = o => h('li', h('div', h('b', o.name), h('small', o.note)), h('span.num' + (o.diff < -5000 ? '.b-good' : ''), signed(o.diff)), o.apply ? btn('바꾸기', () => apply(o), { title: o.name }) : h('a.btn', { href: '#plan' }, '평면으로'));
  const later = laterItems(s.boq), off = new Set(b.later), cut = later.filter(i => off.has(i.id)).reduce((a, i) => a + i.amount + i.laborAmount, 0);
  const toggle = (id, on) => s.save(x => { x.later = on ? [...new Set([...x.later, id])] : x.later.filter(q => q !== id); });
  const keep = keepRows(cost, s.boq), keepSum = keep.reduce((a, r) => a + r.amount, 0);
  return [
    h('section', h('h2', '바꾸면 얼마'), h('p.b-cap', `하나씩 바꿔서 물량부터 다시 계산한 값이야. 지금 총액 ${fmt.man(cost.total)}. 단독으로 바꿀 때 차액이라 여러 개를 합치면 조금 달라져.`),
      groups.map(g => [h('h3.b-og', g), h('ul.b-opts', all.filter(o => o.group === g).map(opt))])),
    h('section', h('h2', '입주하고 나서 해도 되는 것'), h('p.b-cap', '체크하면 이번 예산에서 빼. 사용승인과 안전에 상관없는 것만 모았어. 단, 조경이나 담장이 허가 조건이면 빼지 마.'),
      h('ul.b-later', later.map(i => h('li', field(i.name, { id: 'later-' + i.id, type: 'checkbox', value: off.has(i.id), onchange: v => toggle(i.id, v) }), h('span.num', fmt.man(i.amount + i.laborAmount))))), cut > 0 && note('info', `공사비 ${fmt.man(cut)} 뺐어. 자재 구매 목록에는 그대로 남아 있으니 주문하지 마.`)),
    h('section', h('h2', '줄이면 안 되는 것'), h('p.b-cap', `다 합쳐 ${fmt.man(keepSum)}, 총액의 ${fmt.n(keepSum / cost.total * 100)}%. 여기서 깎자는 업체는 걸러.`), h('div.scroll', h('table.b-keep', h('thead', h('tr', h('th', '항목'), h('th', '왜'), h('th.num', '금액'))), h('tbody', keep.map(r => h('tr', h('td', h('b', r.name)), h('td', r.why), h('td.num', fmt.man(r.amount))))))))];
}
