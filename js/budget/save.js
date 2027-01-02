// 돈 줄이기: 바꾸면 얼마인지 실제로 다시 계산해서 보여준다
import { h, field, note, fmt, confirmBox, toast, group, row } from '../core/ui.js';
import { fold } from '../work/pages.js';
import { runOptions, laterItems, keepRows } from './options.js';

export function saveTab(s) {
  const { ui, cost, b } = s, key = s.project, all = ui.optKey === key ? ui.opts : (ui.optKey = key, ui.opts = runOptions(s.project));
  const signed = v => Math.abs(v) < 5000 ? '차이 없음' : v < 0 ? `-${fmt.man(-v)}` : `+${fmt.man(v)}`, words = v => Math.abs(v) < 5000 ? '차이 없음' : v < 0 ? `${fmt.man(-v)} 절약` : `${fmt.man(v)} 더 듦`;
  const apply = async o => {
    if (!o.apply) { if (await confirmBox(o.name, `${words(o.diff)}. ${o.note}.`, '평면으로 가기')) s.leave('plan'); return; }
    if (!await confirmBox(o.name, `${words(o.diff)}. ${o.note}. 평면·도면·물량이 같이 바뀌어. 위쪽 되돌리기로 취소할 수 있어.`, '내 집에 넣기')) return; s.store.update(p => { o.change(p); }, o.name); toast('바꿨어. 되돌리기로 취소 가능');
  };
  const opt = o => row({ title: o.name, sub: o.note.replace('배치 화면', '평면'), value: h('span' + (o.diff < -5000 ? '.b-good' : ''), signed(o.diff)), onclick: () => apply(o) });
  const top = all.filter(o => o.diff < -5000).slice(0, 5), rest = all.filter(o => !top.includes(o)), groups = [...new Set(rest.map(o => o.group))];
  const later = laterItems(s.boq), off = new Set(b.later), cut = later.filter(i => off.has(i.id)).reduce((a, i) => a + i.amount + i.laborAmount, 0);
  const toggle = (id, on) => s.save(x => { x.later = on ? [...new Set([...x.later, id])] : x.later.filter(q => q !== id); });
  const keep = keepRows(cost, s.boq), keepSum = keep.reduce((a, r) => a + r.amount, 0);
  return { lead: `지금 총액 ${fmt.man(cost.total)}. 하나씩 바꿔서 다시 계산한 값이야.`, body: [
    top.length ? group('많이 줄어드는 것', top.map(opt), '여러 개를 같이 바꾸면 차액이 조금 달라져.') : note('info', '지금 집은 더 싼 선택으로 되어 있어.'),
    rest.length > 0 && fold(ui.open, 'save-rest', `다른 선택 ${rest.length}개`, groups.map(g => h('div.b-plain', h('h3', g), rest.filter(o => o.group === g).map(opt)))),
    later.length > 0 && fold(ui.open, 'later', `입주하고 나서 해도 되는 것 ${later.length}개`, h('p.b-cap', '켜면 이번 예산에서 빼. 단, 조경이나 담장이 허가 조건이면 빼지 마.'), h('div.b-plain', later.map(i => { const f = field(i.name, { id: 'later-' + i.id, type: 'checkbox', value: off.has(i.id), onchange: v => toggle(i.id, v) }); f.querySelector('label').append(h('small', fmt.man(i.amount + i.laborAmount))); return f; }))),
    cut > 0 && note('info', `공사비 ${fmt.man(cut)} 뺐어. 자재 목록에는 그대로 남아 있으니 주문하지 마.`),
    group('줄이면 안 되는 것', keep.map(r => row({ title: r.name, sub: r.why, value: fmt.man(r.amount) })), `다 합쳐 ${fmt.man(keepSum)}, 총액의 ${fmt.n(keepSum / cost.total * 100)}%. 여기서 깎자는 업체는 걸러.`)] };
}
