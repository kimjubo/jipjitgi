// 하자 도감: 증상을 고르면 원인 → 확인 → 고치는 법
import { h, badge, note, btn, segmented } from '../core/ui.js';
import { stageOf } from '../data/stages.js';
const ui = { place: 'all' };
/** 본문의 [고시]·[기준] 표시는 작은 꼬리표로 */
const tagged = s => s.split(/(\[고시\]|\[기준\])/).map(t => /^\[/.test(t) ? h('sup.b-tag', t.slice(1, -1)) : t);

export function defectsPane(mod, { focus, toStage }) {
  if (!mod) return note('info', '하자 도감을 못 불러왔어. 새로고침해 봐.');
  const { DEFECTS, PLACES, URGENT, WARRANTY, DEFECT_SOURCES } = mod, list = h('div.b-defects'), pick = h('div.b-places'); if (focus) ui.place = 'all';
  const rank = { now: 0, soon: 1, watch: 2 }, ol = a => h('ol', a.map(x => h('li', tagged(x))));
  const item = x => h('details.b-defect', { open: x.id === focus, dataset: { key: x.id } }, h('summary', h('span', h('b', x.title), h('small', x.signs)), badge(URGENT[x.urgent].badge, URGENT[x.urgent].name)),
    h('div.in', h('div', h('h4', '왜 생겨'), h('ul', x.causes.map(c => h('li', tagged(c))))), h('div', h('h4', '확인'), ol(x.check)), h('div', h('h4', x.urgent === 'now' ? '할 일' : '고치는 법'), ol(x.fix)),
      h('dl.b-hints', h('div', h('dt', '맡길 곳'), h('dd', x.who)), h('div', h('dt', '직접 해도 되는 범위'), h('dd', x.diy))), h('div', btn(`지을 때 막기: ${stageOf(x.stage).name}`, () => toStage(x.stage), { icon: 'hammer' }))));
  const draw = () => { pick.replaceChildren(segmented(PLACES, ui.place, v => { ui.place = v; focus = null; draw(); }, '어디가 이상해'));
    list.replaceChildren(...DEFECTS.filter(x => ui.place === 'all' || x.place === ui.place).sort((a, b) => rank[a.urgent] - rank[b.urgent] || /119/.test(b.who) - /119/.test(a.who)).map(item)); };
  draw();
  return h('div', h('p.b-mute.b-lead', '증상으로 찾아. 원인은 짐작이라, 구조·전기·가스는 자격자가 봐야 해. 고치기 전에 날짜 나오게 사진부터 찍어.'), pick, list,
    h('section.b-war', h('h3', '업체에 고쳐 달라고 할 수 있는 기간'), h('p.b-mute', '맡겨서 지은 부분만. 계약서에 더 길게 적었으면 그게 유리해.'), h('div.scroll', h('table', h('thead', h('tr', h('th', '공사'), h('th', '기간'), h('th', '근거'))), h('tbody', WARRANTY.map(r => h('tr', r.map(c => h('td', c)))))))),
    h('details.b-src', h('summary', '숫자의 근거'), h('ul', DEFECT_SOURCES.map(s => h('li', `${s.what}: ${s.basis}. ${s.asOf} 확인. ${s.note}. `, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, '자료'))))));
}
