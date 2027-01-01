// 총액 탭
import { h, btn, field, segmented, note, fmt } from '../core/ui.js';
import { compareModes } from '../engine/cost.js';
import { bar, budgetRows, moneyInput } from './parts.js';

/** 집마다 얼마 한 줄 */
const unitLine = u => u.homes ? ['집마다', `약 ${fmt.man(u.perHome)}`, `집 ${u.homes}채 평균 ${fmt.m2(u.homeArea / u.homes)}${u.shops ? `. 가게는 평당 ${fmt.man(u.shopPyeong)}` : ''}. 총액을 바닥면적대로 나눔`] : ['가게 한 칸에', `약 ${fmt.man(u.perShop)}`, `가게 ${u.shops}칸 평균 ${fmt.m2(u.shopArea / u.shops)}. 총액을 바닥면적대로 나눔`];
const mustHire = s => s.cost.units?.homes ? '여러 집이 사는 건물이라 크기와 상관없이 등록된 건설사에 맡겨야 해' : null;
export function summaryTab(s) {
  const { cost, b, d, ui } = s, o = cost.options, rows = budgetRows(cost), max = Math.max(...rows.map(g => g.withVat)), spent = b.ledger.reduce((a, r) => a + r.amount, 0);
  ui.open ||= new Set();
  const fact = (k, v, sub) => h('div', h('dt', k), h('dd', v), sub && h('small', sub));
  const top = h('section.b-top',
    h('div.b-hero', h('p', cost.units ? '다 지을 때까지 드는 돈' : '집 다 지을 때까지 드는 돈'), h('strong', fmt.man(cost.total)), h('small', '땅값 빼고, 부가세와 예비비 포함. 추정이라 견적을 받으면 바뀌어')),
    h('dl.b-facts', fact('평당', fmt.man(cost.perPyeong), '전부 합쳐서'), fact('평당 공사비만', fmt.man(cost.buildPerPyeong), '업체 견적과 비교할 값(부가세 별도)'),
      cost.units && fact(...unitLine(cost.units)), cost.land.price > 0 && fact('땅까지', fmt.man(cost.total + cost.land.total), `땅 ${fmt.man(cost.land.price)}, 땅 취득세 ${fmt.man(cost.land.tax)}`), cost.liftYear > 0 && fact('엘리베이터 유지비', `해마다 ${fmt.man(cost.liftYear)}`, '점검·보험·전기 추정. 총액에는 첫해만'), spent > 0 && fact('지금까지 쓴 돈', fmt.man(spent), `총액의 ${fmt.n(spent / cost.total * 100)}%`)));
  const chg = s.change, changed = chg.count > 0 && h('div.b-changed', h('span', '바뀐 총액'), h('strong', fmt.man(cost.total + chg.amount)), h('small', `승인된 설계변경 ${chg.count}건, ${chg.amount < 0 ? `${fmt.man(-chg.amount)} 줄어듦` : `${fmt.man(chg.amount)} 늘어남`}${chg.days ? `, ${Math.abs(chg.days)}일 ${chg.days < 0 ? '당겨짐' : '늦어짐'}` : ''}. `, h('a', { href: '#team' }, '업체·견적에서 보기')));
  const line = g => {
    const el = h('details.b-line', { open: ui.open.has(g.id) }, h('summary', h('span.b-name', g.name), bar(g.withVat, max, g.kind === 'direct' ? '' : 'soft'), h('span.num.b-amt', fmt.man(g.withVat)), h('span.num.b-pct', g.withVat < cost.total * .01 ? '<1%' : fmt.n(g.withVat / cost.total * 100) + '%')), detail(g));
    el.addEventListener('toggle', () => el.open ? ui.open.add(g.id) : ui.open.delete(g.id)); return el;
  };
  const detail = g => g.kind === 'direct'
    ? h('div.b-detail', h('p', `자재 ${fmt.man(g.material)} + 시공 ${fmt.man(g.labor)} + 부가세 ${fmt.man(g.withVat - g.amount)}`), h('ul.b-big', [...g.items].sort((x, y) => y.amount - x.amount).slice(0, 6).map(i => h('li', h('span', i.name), h('span.num', fmt.man(i.amount))))), h('a', { href: '#materials' }, `품목 ${g.items.length}개 단가 고치기`))
    : h('div.b-detail', g.items.map(i => h('div.b-item', h('div', h('b', i.name), ' ', i.sure ? h('span.badge.ok', '계산식 확인') : i.edited ? h('span.badge.info', '직접 입력') : h('span.badge.warn', '추정'), h('small', i.basis)),
      i.fixed ? h('span.num', fmt.won(i.amount)) : h('div.b-edit', h('div.ctl', moneyInput('bi-' + i.id, i.name + ' 금액', i.amount, v => s.save(x => { if (v == null) delete x.over[i.id]; else x.over[i.id] = v; })), h('span.suf', '원')), i.edited && btn(`계산값 ${fmt.man(i.base)}으로`, () => s.save(x => { delete x.over[i.id]; }), { kind: 'ghost' })))),
      g.withVat - g.amount > 1 && h('p.b-vat', `여기에 부가세 ${fmt.man(g.withVat - g.amount)} 더함`));
  const group = (t, kind) => { const list = rows.filter(g => kind.includes(g.kind)); return [h('div.b-gh', h('h3', t), h('span.num', fmt.man(list.reduce((a, g) => a + g.withVat, 0)))), ...list.map(line)]; };

  const set = (k, v) => s.save(x => { x[k] = v; });
  const settings = h('section.b-set', h('h2', '계산 조건'),
    h('div', h('p.b-lab', '누가 짓나'), segmented([['직영', '내가 직접(직영)'], ['도급', '업체에 맡김(도급)']], o.mode, v => { if (v === '직영' && !o.selfOk) return; set('mode', v); }, '짓는 방식'), !o.selfOk && h('p.b-hint', mustHire(s) || `연면적 ${fmt.m2(d.areas.gross)}. 200㎡를 넘으면 업체에 맡겨야 해`)),
    field('지역', { id: 'b-region', value: b.region, options: [['', `자동(${o.region || '주소 없음, 수도권으로'})`], '수도권', '비수도권'], hint: `세금 기준 면적 ${o.limit}㎡. ${o.x ? (o.taxed ? `과세 몫 ${Math.round(o.taxed * 100)}%(가게·큰 집)` : '집마다 모두 이하') : `지금 집은 ${o.small ? '이하' : '초과'}`}`, onchange: v => set('region', v) }),
    field('예비비', { id: 'b-res', type: 'number', min: 0, max: 50, value: o.contingency, suffix: '%', hint: '처음 짓는 직영이면 15% 권장', onchange: v => set('contingency', Math.min(50, Math.max(0, v))) }),
    o.mode === '직영' ? field('시공비 중 세금계산서 받는 몫', { id: 'b-inv', type: 'number', min: 0, max: 100, value: b.invoice, suffix: '%', hint: '업체에 맡긴 몫엔 부가세 10%가 붙어', onchange: v => set('invoice', Math.min(100, Math.max(0, v))) })
      : field('업체 관리비·이윤', { id: 'b-ohp', type: 'number', min: 0, max: 40, value: b.ohp, suffix: '%', hint: '견적서의 일반관리비와 이윤을 더한 비율', onchange: v => set('ohp', Math.min(40, Math.max(0, v))) }),
    d.areas.gross > 0 && d.areas.gross <= 33 && field('담장·대문·잔디도 같이', { id: 'b-yard', type: 'checkbox', value: b.yard, hint: '33㎡ 이하 작은 집은 처음에 빼 놨어. 보도블록과 외부등도 같이 들어가', onchange: v => set('yard', v) }),
    !o.x && field('농촌주택개량사업에 뽑힘', { id: 'b-rural', type: 'checkbox', value: b.rural, hint: d.areas.gross > 150 ? '150㎡ 이하만 돼' : '취득세 최대 280만원 감면', onchange: v => set('rural', v) }),
    s.project.site.landCategory === '임야' && field('보전산지야', { id: 'b-forest', type: 'checkbox', value: b.reserveForest, hint: '토지이음에서 확인', onchange: v => set('reserveForest', v) }));

  return [top, changed, h('div.b-cols', h('section.b-lines', h('h2', '어디에 드나'), h('p.b-cap', '줄을 누르면 속이 보여. 부가세는 각 줄에 들어 있어'), group('공사비', ['direct']), group('공사 밖에 드는 돈', ['indirect', 'tax']), group('비상금', ['reserve'])), settings), modes(s)];
}

function modes(s) {
  const { contract: c, self } = compareModes(s.project, s.d, s.boq), g = (x, id) => x.groups.find(q => q.id === id)?.amount || 0;
  const rows = [['자재', x => x.material], ['시공', x => x.labor], ['업체 관리비·이윤', x => x.options.mode === '도급' ? g(x, 'manage') : 0], ['현장관리인·식대·공구', x => x.options.mode === '직영' ? g(x, 'manage') : 0], ['설계·인허가·부담금·보험', x => x.indirect - g(x, 'manage')], ['세금', x => x.taxes], ['예비비', x => x.contingency]];
  const diff = self ? c.total - self.total : 0;
  return h('section.b-modes', h('h2', '직영이냐 도급이냐'),
    self ? h('p', diff > 0 ? `직영이 ${fmt.man(diff)} 적게 나와. 대신 공정표로 약 ${self.months}개월 동안 현장을 네가 지켜야 하고, 잘못 지은 책임도 네가 져. 실수 한 번이면 차이가 사라져.` : `직영이 ${fmt.man(-diff)} 더 들어. 맡기는 게 나아.`) : note('warn', `${mustHire(s) || '200㎡를 넘어서 직영은 못 해'}. 건설사업자 등록증을 확인하고 계약해.`),
    h('div.scroll', h('table', h('thead', h('tr', h('th', '항목'), self && h('th.num', '직영'), h('th.num', '도급'))), h('tbody', rows.map(([n, f]) => h('tr', h('td', n), self && h('td.num', f(self) ? fmt.man(f(self)) : '없음'), h('td.num', f(c) ? fmt.man(f(c)) : '없음'))), h('tr.b-sum', h('td', '합계'), self && h('td.num', fmt.man(self.total)), h('td.num', fmt.man(c.total))),
      [['하자 책임', '팀마다 따로 따져야 해', '시공사 한 곳. 하자보증을 계약서에 넣어'], ['사람 다침', '네가 사업주. 산재보험 신고부터', '시공사가 사업주'], ['네 시간', '거의 매일 현장', '중요한 날과 돈 줄 때']].map(([n, a, z]) => h('tr', h('td', n), self && h('td', a), h('td', z)))))),
    s.b.over && Object.keys(s.b.over).length > 0 && h('p.b-cap', '직접 고친 금액은 양쪽에 똑같이 들어가'));
}
