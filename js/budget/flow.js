// 달마다 필요한 돈: 공정표 날짜대로 매달 필요한 현금
import { h, note, fmt, group, row } from '../core/ui.js';
import { fold } from '../work/pages.js';
import { monthName, PAY } from './cash.js';
import { fundPlan } from './draw.js';
import { loanInit } from './loan.js';
import { moneyField } from './parts.js';

export function flowTab(s) {
  const { cost, b, ui, flow } = s;
  if (!flow.length) return [note('info', h('p', '일정이 아직 없어서 월별로 못 나눠.'), h('p', h('a', { href: '#schedule' }, '일정으로 가기')))];
  const actual = {}; b.ledger.forEach(r => { const k = r.date.slice(0, 7); actual[k] = (actual[k] || 0) + r.amount; });
  const peak = flow.reduce((a, m) => m.amount > a.amount ? m : a), max = peak.amount, fund = b.funds, loan = b.loan?.amount || 0;
  const L = { ...loanInit(), ...b.loan }, plan = fundPlan({ flow, own: fund, limit: loan, rate: L.rate, first: L.draw === 'land' ? L.first : 0 }); // 대출 화면과 같은 계산
  let acc = 0, interest = 0; const rows = flow.map((m, i) => ({ ...m, acc: acc += m.amount, left: fund == null ? null : (interest += plan.rows[i].interest, fund + loan - acc - interest) })), broke = rows.find(r => r.left != null && r.left <= -.5);
  const detail = h('div.b-month', { 'aria-live': 'polite' }), cols = h('div.b-cols-chart', { role: 'group', 'aria-label': '월별로 필요한 돈. 막대를 누르면 내역이 나와' }), wrap = h('div.scroll', cols);
  const pick = k => { ui.month = k; [...cols.children].forEach(c => c.setAttribute('aria-pressed', String(c.dataset.k === k))); const m = rows.find(r => r.key === k), many = m.items.length > 5, all = ui.monthAll; detail.replaceChildren(group(`${monthName(k)}에 ${fmt.man(m.amount)}`, m.items.length ? [...m.items.slice(0, all ? 99 : 5).map(i => row({ title: i.name, value: fmt.man(i.amount) })), many && h('button.r.b-moreline', { type: 'button', onclick: () => { ui.monthAll = !all; pick(k); } }, all ? '줄여 보기' : `${m.items.length - 5}개 더`)].filter(Boolean) : [row({ title: '나갈 돈 없음' })])); };
  cols.append(...rows.map(m => { const lab = `${monthName(m.key)} ${fmt.man(m.amount)}`; return h('button.b-col', { type: 'button', title: lab, 'aria-label': lab, 'aria-pressed': 'false', dataset: { k: m.key }, onclick: () => pick(m.key) },
    h('span.b-plot', m.key === peak.key && h('span.b-peak', fmt.man(m.amount)), h('span.b-vbar', { style: { height: Math.max(m.amount ? 1 : 0, m.amount / max * 100) + '%' } })), h('span.b-mon', `${+m.key.slice(5)}월`), h('span.b-yr', m.key.endsWith('-01') || m === rows[0] ? m.key.slice(0, 4) : '\u00a0')); }));
  const now = rows.some(r => r.key === ui.month) ? ui.month : peak.key; pick(now);
  requestAnimationFrame(() => { const c = [...cols.children].find(x => x.dataset.k === now); if (c) wrap.scrollLeft = c.offsetLeft - wrap.offsetLeft - wrap.clientWidth / 2; });
  return { lead: `${monthName(peak.key)}에 제일 많이 나가. 한 달 전에 ${fmt.man(peak.amount)}을 통장에 넣어 둬.`, body: [
    wrap, detail,
    h('section.b-fund', h('h2', '내 돈으로 버티나'), moneyField('b-funds', '지금 쓸 수 있는 내 돈', b.funds, v => s.save(x => { x.funds = v; }), { hint: loan ? `대출 ${fmt.man(loan)}을 더하고 공사 중 이자를 빼서 계산` : '대출에 금액을 넣으면 같이 계산해' }),
      fund != null && (broke ? note('fail', `${monthName(broke.key)}에 ${fmt.man(-broke.left)} 모자라. 그 전에 대출을 받거나 규모를 줄여.`) : note(rows.at(-1).left < cost.contingency ? 'warn' : 'info', `끝까지 버텨. 다 내고 ${fmt.man(rows.at(-1).left)} 남아.${rows.at(-1).left < cost.contingency ? ` 예비비 ${fmt.man(cost.contingency)}보다 적어서 위험해.` : ''}`))),
    fold(ui.open, 'flow-table', '달마다 표로 보기', h('div.scroll', h('table', h('thead', h('tr', h('th', '월'), h('th.num', '나갈 돈'), h('th.num', '누적'), h('th.num', '실제 쓴 돈'), fund != null && h('th.num', '남는 돈'))),
      h('tbody', rows.map(m => h('tr', h('td.b-nw', monthName(m.key)), h('td.num', fmt.man(m.amount)), h('td.num', fmt.man(m.acc)), h('td.num', actual[m.key] ? fmt.man(actual[m.key]) : '-'), fund != null && h('td.num' + (m.left < 0 ? '.b-over' : ''), m.left < 0 ? '부족 ' + fmt.man(-m.left) : fmt.man(m.left)))))))),
    cost.options.mode === '도급' && fold(ui.open, 'flow-pay', '업체에 나눠 내는 순서', h('p.b-cap', '끝난 만큼만 내. 앞당겨 달라고 하면 거절해. 비율은 예시라 계약서에서 정해.'), h('div.b-plain', PAY.map(([n, p]) => row({ title: n, value: p + '%' })))),
    h('p.b-cap', '자재는 주문하는 달, 시공비는 일이 끝나는 달로 계산해. 날짜는 ', h('a', { href: '#schedule' }, '일정'), '을 따라가. 예비비 ', fmt.man(cost.contingency), '은 막대에 없으니 통장을 따로 만들어.', s.change.count > 0 && ' 승인된 설계변경은 돈 줄 달을 몰라서 공사 끝나는 달에 넣었어.')] };
}
