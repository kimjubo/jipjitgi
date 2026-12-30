// 대출 탭 아래쪽: 달마다 내 돈과 대출이 어떻게 움직이나, 공사가 늦으면 얼마 더 드나
import { h, field, note, fmt, segmented } from '../core/ui.js';
import { monthName } from './cash.js';
import { moneyField } from './parts.js';
import { fundPlan, loanNeeded, upkeep, delayCost } from './draw.js';

export function drawSection(s, L, set) {
  const { cost, b, ui, flow } = s, land = L.draw === 'land', loan = L.amount || 0, own = b.funds, spent = b.ledger.reduce((a, r) => a + r.amount, 0);
  const title = h('h2', '공사 중 돈 흐름');
  if (!flow.length) return [h('section', title, note('info', h('p', '공정표가 아직 없어서 월별로 못 나눠.'), h('p', h('a', { href: '#schedule' }, '공정표로 가기'))))];
  const landCap = cost.land.price * L.ltv / 100, p = fundPlan({ flow, own, limit: loan, rate: L.rate, first: land ? L.first : 0 });
  const form = h('div.b-drawform', moneyField('ln-funds', '내 돈', own, v => s.save(x => { x.funds = v; }), { hint: spent > 0 ? `공사를 처음부터 계산해. 이미 쓴 ${fmt.man(spent)}도 더해서 넣어` : '땅값 빼고 공사에 쓸 돈. 월별 돈 탭과 같은 값' }),
    h('div.field', h('p.b-lab', '대출 받는 순서'), segmented([['own', '내 돈 먼저'], ['land', '땅 담보로 먼저']], land ? 'land' : 'own', v => set({ draw: v }), '대출 받는 순서')),
    land && moneyField('ln-first', '첫 달에 미리 받을 돈', L.first, v => set({ first: v }), { hint: !loan ? '위에서 빌릴 돈부터 넣어' : L.first > loan ? `빌릴 돈 ${fmt.man(loan)}까지만 계산해` : landCap > 0 ? `땅값의 ${L.ltv}%면 ${fmt.man(landCap)}` : '얼마까지 되는지 은행에 확인' }));
  const top = [title, h('p.b-cap', land ? '첫 달에 일부를 미리 받고, 통장이 비면 나머지를 달마다 나눠 받는 걸로 계산해.' : '내 돈을 먼저 쓰고, 모자란 달부터 필요한 만큼만 나눠 받는 걸로 계산해.'), form];
  if (own == null) return [h('section.b-draw', top, h('p.b-empty', '내 돈을 넣으면 언제부터 대출을 쓰는지, 언제 모자라는지 달마다 나와. 없으면 0을 넣어.')), delays(s, L, p, loan)];
  return [h('section.b-draw', top, verdict(s, L, p, loan, landCap), chart(p, ui, land), table(p, ui, land),
    h('p.b-cap', `이자는 빌린 다음 달부터 내고, 공사 중엔 원금을 안 갚는 걸로 봤어. 예비비 ${fmt.man(cost.contingency)}은 표에 없어.${s.change.count ? ' 승인된 설계변경은 돈 줄 달을 몰라서 공사 끝나는 달에 넣었어.' : ''} 은행이 실제로 나눠 주는 날과 조건은 확인 필요.`)), delays(s, L, p, loan)];
}

function verdict(s, L, p, loan, landCap) {
  const { cost, b, flow } = s, need = loanNeeded({ flow, own: b.funds, rate: L.rate, first: L.draw === 'land' ? L.first : 0, reserve: cost.contingency }), out = [], span = p.start ? p.rows.length - p.rows.indexOf(p.start) : 0;
  if (p.broke) out.push(note('fail', h('p', h('b', `${monthName(p.broke.key)}에 돈이 바닥나. 그달 ${fmt.man(p.broke.miss)}, 끝까지 모두 ${fmt.man(p.short)} 모자라.`)), h('p', `예비비까지 챙기려면 ${loan ? '빌릴 돈을 모두 ' : ''}${fmt.man(need)}${loan ? '으로 올리거나' : ' 빌리거나'} 집을 줄여.`)));
  else out.push(note(p.spare < cost.contingency ? 'warn' : 'info', h('p', h('b', p.start ? `끝까지 버텨. 대출은 ${monthName(p.start.key)}부터 써.` : '대출 없이 끝까지 버텨.')), h('p', `남는 여유 ${fmt.man(p.spare)}.${p.spare < cost.contingency ? ` 예비비 ${fmt.man(cost.contingency)}보다 적어서 위험해.` : p.start && loan - p.balance >= 1e4 ? ` 빌릴 돈 중 ${fmt.man(loan - p.balance)}은 안 써도 돼.` : ''}`)));
  if (L.draw === 'land' && landCap > 0 && Math.min(L.first || 0, loan) > landCap) out.push(note('warn', `땅값의 ${L.ltv}%인 ${fmt.man(landCap)}보다 많이 미리 받는 계산이야. 땅만 담보로 그만큼 되는지 은행에 먼저 물어봐.`));
  if (span > L.grace) out.push(note('warn', `대출을 쓰는 공사 기간이 ${span}개월인데 이자만 내는 기간은 ${L.grace}개월이야. 공사 중에 원금도 갚게 되니 거치를 늘릴 수 있는지 물어봐.`));
  return out;
}

function chart(p, ui, land) {
  const { rows } = p, own = land ? '통장에 있던 돈' : '내 돈', peak = rows.reduce((a, m) => m.need > a.need ? m : a), max = peak.need || 1, top = Math.max(1, p.balance), fact = (k, v, bad) => h('div', h('dt', k), h('dd' + (bad ? '.b-over' : ''), v));
  const detail = h('div.b-month', { 'aria-live': 'polite' }), cols = h('div.b-cols-chart.b-flow2', { role: 'group', 'aria-label': '달마다 나가는 돈과 대출 잔액. 막대를 누르면 내역이 나와' }), wrap = h('div.scroll', cols);
  const pick = k => { ui.drawMonth = k; [...cols.children].forEach(c => c.setAttribute('aria-pressed', String(c.dataset.k === k))); const m = rows.find(r => r.key === k);
    detail.replaceChildren(h('h3', `${monthName(k)}에 ${fmt.man(m.need)} 나가`), h('dl.b-facts', fact('이 중 이자', fmt.man(m.interest)), m.got > 0 && fact('미리 받은 대출', fmt.man(m.got)), fact(`${own}에서`, fmt.man(m.cash)), fact('새로 빌림', fmt.man(m.draw)), m.miss > 0 && fact('모자람', fmt.man(m.miss), true), fact('통장에 남는 돈', fmt.man(m.left)), fact('대출 잔액', fmt.man(m.balance)))); };
  const seg = (v, c) => v > 0 && h('span.b-seg.' + c, { style: { height: v / max * 100 + '%' } });
  cols.append(...rows.map((m, i) => { const lab = `${monthName(m.key)} 나갈 돈 ${fmt.man(m.need)}, 대출 잔액 ${fmt.man(m.balance)}${m.miss ? `, ${fmt.man(m.miss)} 모자람` : ''}`;
    return h('button.b-col', { type: 'button', title: lab, 'aria-label': lab, 'aria-pressed': 'false', dataset: { k: m.key }, onclick: () => pick(m.key) },
      h('span.b-plot', m === peak && h('span.b-peak', fmt.man(m.need)), h('span.b-stack', seg(m.miss, 'miss'), seg(m.draw, 'loan'), seg(m.cash, 'own'))),
      p.balance > 0 && h('span.b-plot.b-bal', i === 0 && h('span.b-bt', '대출 잔액'), h('span.b-stack', m.balance > 0 && h('span.b-seg.loan', { style: { height: m.balance / top * 100 + '%' } }), m === rows.at(-1) && h('span.b-peak', fmt.man(m.balance)))),
      h('span.b-mon', `${+m.key.slice(5)}월`), h('span.b-yr', m.key.endsWith('-01') || i === 0 ? m.key.slice(0, 4) : '\u00a0')); }));
  const key = rows.some(r => r.key === ui.drawMonth) ? ui.drawMonth : (p.broke || p.start || peak).key; pick(key);
  requestAnimationFrame(() => { const c = [...cols.children].find(x => x.dataset.k === key); if (c) wrap.scrollLeft = c.offsetLeft - wrap.offsetLeft - wrap.clientWidth / 2; });
  return [h('div.b-legend', h('span', h('i.k.own'), own), p.start && h('span', h('i.k.loan'), '대출'), p.broke && h('span', h('i.k.miss'), '모자람')), wrap, detail];
}

function table(p, ui, land) {
  const el = h('details.b-yr-table', { open: !!ui.drawTable }, h('summary', '달마다 표로 보기'), h('div.scroll', h('table.b-drawtable', h('thead', h('tr', h('th', '월'), ['나갈 돈', '이자', land ? '통장에서' : '내 돈에서', '새로 빌림', p.broke && '모자람', '통장 잔액', '대출 잔액'].filter(Boolean).map(t => h('th.num', t)))),
    h('tbody', p.rows.map(m => h('tr', h('td.b-nw', monthName(m.key)), h('td.num', fmt.man(m.amount)), h('td.num', fmt.man(m.interest)), h('td.num', fmt.man(m.cash)), h('td.num', fmt.man(m.got + m.draw)), p.broke && h('td.num' + (m.miss ? '.b-over' : ''), m.miss ? fmt.man(m.miss) : '-'), h('td.num', fmt.man(m.left)), h('td.num', fmt.man(m.balance)))),
      h('tr.b-sum', h('td', '합계'), h('td.num', fmt.man(p.rows.reduce((a, m) => a + m.amount, 0))), h('td.num', fmt.man(p.interest)), h('td.num', fmt.man(p.rows.reduce((a, m) => a + m.cash, 0))), h('td.num', fmt.man(p.balance)), p.broke && h('td.num.b-over', fmt.man(p.short)), h('td.num', fmt.man(p.left)), h('td.num', fmt.man(p.balance)))))));
  el.addEventListener('toggle', () => { ui.drawTable = el.open; }); return el;
}

function delays(s, L, p, loan) {
  const { cost, change } = s, self = cost.options.mode === '직영', keep = upkeep(cost, s.boq), balance = s.b.funds == null ? loan : p.balance, at = days => delayCost(days, { balance, rate: L.rate, keep });
  const rows = [...(change.days > 0 ? [[`승인된 설계변경 ${change.days}일`, at(change.days)]] : []), ...[2, 4, 8, 12].map(w => [`${w}주`, at(w * 7)])];
  return h('section.b-delay', h('h2', '공사가 늦어지면'), h('p.b-cap', balance > 0 ? `대출 ${fmt.man(balance)}을 다 쓴 막바지에 늦는다고 볼 때 더 드는 돈.` : `더 드는 돈. ${loan ? '대출을 안 쓰니' : '빌릴 돈을 안 넣어서'} 이자는 0원이야.`),
    h('div.scroll', h('table', h('thead', h('tr', h('th', '늦는 기간'), h('th.num', '이자'), h('th.num', '현장 유지비'), h('th.num', '합계'))), h('tbody', rows.map(([n, r]) => h('tr', h('td', n), h('td.num', fmt.man(r.interest)), h('td.num', fmt.man(r.site)), h('td.num', h('b', fmt.man(r.total)))))))),
    h('p.b-cap', keep.length ? `유지비는 예산에 있는 값이야. 한 달에 ${keep.map(k => `${k.name} ${fmt.man(k.month)}`).join(', ')}.${keep.some(k => k.whole) ? ' 임대는 달 단위라 하루만 넘겨도 한 달치로 쳤어.' : ''} ` : '예산에 현장 유지비 항목이 없어. ',
      self ? '비계 연장 임대료, 쉬는 팀 품값, 지금 사는 집 월세는 안 들어 있어. 업체에 확인해.' : '업체가 내는 임대료와 지금 사는 집 월세는 안 들어 있어. 업체 탓에 늦으면 누가 얼마를 내는지 계약서에서 확인해.'));
}
