// 대출 탭: 한도 어림, 매달 갚는 돈, 이자. 공사 중 돈 흐름은 draw-view.js
import { h, field, note, fmt, segmented } from '../core/ui.js';
import { loanPlan, loanLimit } from './cash.js';
import { moneyField } from './parts.js';
import { fundPlan, loanNeeded } from './draw.js';
import { drawSection } from './draw-view.js';
const PRESET = { 일반: { rate: 5.1, years: 30, grace: 12, method: '원리금균등' }, 농촌: { rate: 2, years: 20, grace: 12, method: '원금균등' } };
export const loanInit = () => ({ kind: '일반', amount: null, income: null, other: 0, ltv: 70, dsr: 40, stress: 1.5, draw: 'own', first: null, ...PRESET.일반 });

export function loanTab(s) {
  const { cost, b, d } = s, L = { ...loanInit(), ...b.loan }, rural = L.kind === '농촌', set = o => s.save(x => { x.loan = { ...loanInit(), ...x.loan, ...o }; });
  const value = cost.land.price + cost.direct, months = Math.round(L.years * 12), lim = loanLimit({ value, ltv: L.ltv, income: L.income || 0, other: L.other || 0, dsr: L.dsr, stress: rural ? 0 : L.stress, rate: L.rate, months, grace: L.grace });
  const cap = rural ? Math.min(25e7, lim.limit) : lim.limit, plan = L.amount > 0 ? loanPlan({ amount: L.amount, rate: L.rate, months, grace: L.grace, method: L.method }) : null, ready = s.flow.length && b.funds != null, need = b.funds == null ? null : ready ? loanNeeded({ flow: s.flow, own: b.funds, rate: L.rate, first: L.draw === 'land' ? L.first : 0, reserve: cost.contingency }) : Math.max(0, cost.total + s.change.amount - b.funds);
  const build = ready && L.amount > 0 ? fundPlan({ flow: s.flow, own: b.funds, limit: L.amount, rate: L.rate, first: L.draw === 'land' ? L.first : 0 }).interest : null;
  const num = (id, label, k, suffix, o = {}) => field(label, { id: 'ln-' + id, type: 'number', value: L[k], suffix, min: 0, step: 'any', ...o, onchange: v => set({ [k]: Math.min(o.max ?? 1e9, Math.max(o.min ?? 0, v || 0)) }) });
  const form = h('section.b-loanform',
    segmented([['일반', '일반 은행 대출'], ['농촌', '농촌주택개량']], L.kind, k => set({ kind: k, ...PRESET[k] }), '대출 종류'),
    rural && note(d.areas.gross > 150 ? 'fail' : 'info', d.areas.gross > 150 ? `연면적 ${fmt.m2(d.areas.gross)}. 150㎡ 이하만 신청돼.` : '2026년 공고 기준 신축 최대 2억 5천만원, 고정 연 2%(만 40세 미만 1.5%). 신청은 보통 연초, 시·군마다 달라. 뽑힌 다음에 착공해야 하는지 꼭 물어봐.'),
    h('div.b-form', moneyField('ln-amount', '빌릴 돈', L.amount, v => set({ amount: v }), { hint: need != null ? `${ready ? '공사 중 이자와 예비비까지 ' : ''}모자란 돈은 ${fmt.man(need)}` : '' }), moneyField('ln-income', '1년 소득(세금 떼기 전)', L.income, v => set({ income: v })), moneyField('ln-other', '다른 대출에 1년간 갚는 돈', L.other, v => set({ other: v || 0 })),
      num('rate', '이자율', 'rate', '%/년', { max: 30 }), num('years', '전체 기간', 'years', '년', { min: 1, max: 50 }), num('grace', '이자만 내는 기간(거치)', 'grace', '개월', { max: 120 }),
      field('갚는 방법', { id: 'ln-method', value: L.method, options: [['원리금균등', '매달 같은 돈(원리금균등)'], ['원금균등', '점점 줄어듦(원금균등)'], ['만기일시', '이자만 내다 끝에 한 번에']], onchange: v => set({ method: v }) }),
      num('ltv', '담보 비율(LTV)', 'ltv', '%', { max: 100, hint: '규제지역은 40%로 낮춰' }), num('dsr', '소득 비율(DSR)', 'dsr', '%', { max: 100 }), !rural && num('stress', '심사 때 더하는 이자', 'stress', '%p', { max: 10, hint: '스트레스 금리. 지역마다 달라' })));
  const row = (k, v, sub) => h('div', h('dt', k), h('dd', v), sub && h('small', sub));
  const out = h('section.b-loanout', { 'aria-live': 'polite' }, h('h2', '한도 어림'),
    h('dl.b-facts', row('담보로 보면', fmt.man(lim.byValue), `땅값+공사비 ${fmt.man(value)}의 ${L.ltv}%`), row('소득으로 보면', lim.byIncome == null ? '소득을 넣어' : fmt.man(lim.byIncome), lim.byIncome == null ? '' : `1년 갚는 돈이 소득의 ${L.dsr}%까지`), row('둘 중 작은 값', fmt.man(cap), rural ? '사업 한도 2억 5천만원 반영' : '')),
    L.amount > cap && note('fail', `한도보다 ${fmt.man(L.amount - cap)} 많아. 빌릴 돈을 줄이거나 집을 줄여.`),
    plan ? [h('h2', '갚는 돈'), h('dl.b-facts', L.grace > 0 && row('거치 중 매달', fmt.won(plan.first)), row(L.method === '원금균등' ? '갚기 시작한 첫 달' : L.method === '만기일시' ? '매달 이자' : '매달', fmt.won(L.method === '만기일시' ? plan.first : plan.rows[Math.min(L.grace, plan.rows.length - 1)].pay)), row('이자 모두', fmt.man(plan.interest), `원금의 ${fmt.n(plan.interest / L.amount * 100)}%`), build == null ? row(`공사 ${cost.months}개월 이자`, fmt.man(L.amount * L.rate / 1200 * cost.months), '처음에 다 빌린다고 볼 때. 총액에 안 들어 있어') : row('공사 중 이자', fmt.man(build), '아래처럼 나눠 받을 때. 총액에 안 들어 있어')),
      h('details.b-yr-table', h('summary', '해마다 보기'), h('div.scroll', h('table', h('thead', h('tr', h('th', '해'), h('th.num', '갚은 원금'), h('th.num', '이자'), h('th.num', '남은 빚'))), h('tbody', Array.from({ length: Math.ceil(plan.rows.length / 12) }, (_, y) => { const q = plan.rows.slice(y * 12, y * 12 + 12), t = k => q.reduce((a, r) => a + r[k], 0); return h('tr', h('td', `${y + 1}년째`), h('td.num', fmt.man(t('principal'))), h('td.num', fmt.man(t('interest'))), h('td.num', fmt.man(q.at(-1).left))); })))))] : h('p.b-cap', '빌릴 돈을 넣으면 매달 갚을 돈이 나와.'),
    note('warn', '진짜 한도는 은행 심사로 정해져. 짓는 중엔 집이 아직 없어서 땅만 담보로 보고, 공사 진도에 맞춰 나눠 주는 일이 흔해. 땅 사기 전에 은행 두 곳에 물어봐. 비율과 이자는 기준값이고 규제가 자주 바뀌어.'));
  return [h('div.b-cols.b-loan', form, out), ...drawSection(s, L, set)];
}
