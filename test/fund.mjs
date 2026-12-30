// node test/fund.mjs — 공사 중 자금 계획 점검. 기대값은 손계산
import assert from 'assert';
import { fundPlan, loanNeeded, addToFlow, lastWorkMonth, upkeep, delayCost } from '../js/budget/draw.js';
import { cashFlow } from '../js/budget/cash.js';
import { defaultProject, derive } from '../js/core/model.js'; import { computeBOQ } from '../js/engine/boq.js'; import { computeCost } from '../js/engine/cost.js'; import { computeSchedule, orderPlan } from '../js/engine/schedule.js';
const near = (a, b, e = .01) => assert(Math.abs(a - b) <= e, `${a} != ${b}`), flow = [100, 100, 100].map((v, i) => ({ key: `2027-0${i + 1}`, amount: v * 1e4, items: [] })), W = 1e4;

// 내 돈 150만, 한도 200만, 연 12%(월 1%). 2월 50만 빌림 → 3월 이자 5천원, 100.5만 빌림 → 잔액 150.5만
let p = fundPlan({ flow, own: 150 * W, limit: 200 * W, rate: 12 });
assert.deepEqual(p.rows.map(r => Math.round(r.cash / W)), [100, 50, 0]); near(p.rows[1].draw, 50 * W); near(p.rows[2].interest, 5000); near(p.balance, 1505000); near(p.spare, 495000); assert.equal(p.start.key, '2027-02'); assert.equal(p.broke, null); near(p.interest, 5000);
// 한도 100만이면 3월에 100.5만 필요한데 50만만 → 50.5만 모자람
p = fundPlan({ flow, own: 150 * W, limit: 100 * W, rate: 12 }); assert.equal(p.broke.key, '2027-03'); near(p.short, 505000); near(p.balance, 100 * W);
// 땅 담보로 첫 달 80만 미리: 통장 230 → 130 → (이자 0.8) 29.2 → 3월 이자 0.8, 100.8 필요, 71.6 더 빌림
p = fundPlan({ flow, own: 150 * W, limit: 200 * W, rate: 12, first: 80 * W }); near(p.rows[0].left, 130 * W); near(p.rows[1].left, 292000); near(p.rows[2].draw, 716000); near(p.balance, 1516000); near(p.interest, 16000); assert.equal(p.start.key, '2027-01');
// 미리 받는 돈은 한도까지만. 대출이 없으면 이자도 없다. 이자 0%. 빈 값
near(fundPlan({ flow, own: 0, limit: 50 * W, rate: 0, first: 999 * W }).rows[0].got, 50 * W); p = fundPlan({ flow, own: 300 * W }); assert.equal(p.start, null); assert.equal(p.broke, null); near(p.spare, 0);
p = fundPlan({ flow, own: null, limit: null, rate: 5 }); assert.equal(p.broke.key, '2027-01'); near(p.short, 300 * W); assert.equal(fundPlan({ flow: [] }).rows.length, 0); assert.equal(loanNeeded({ flow: [] }), 0);
// 필요한 대출: 위 첫 사례 150.5만 + 예비비 20만. 그만큼 빌리면 예비비가 딱 남는다
near(loanNeeded({ flow, own: 150 * W, rate: 12 }), 1505000); near(loanNeeded({ flow, own: 150 * W, rate: 12, reserve: 20 * W }), 1705000); near(fundPlan({ flow, own: 150 * W, limit: 1705000, rate: 12 }).spare, 20 * W);
near(loanNeeded({ flow, own: 150 * W, rate: 12, first: 80 * W }), 1516000); near(loanNeeded({ flow, own: 350 * W, rate: 0, first: 80 * W }), 0);
// 설계변경 넣기: 늘면 그달에, 줄면 앞달로 거슬러 뺀다. 원본은 그대로
assert.deepEqual(addToFlow(flow, '2027-02', '변경', 30 * W).map(m => m.amount / W), [100, 130, 100]); assert.deepEqual(addToFlow(flow, '2027-02', '변경', -130 * W).map(m => m.amount / W), [70, 0, 100]); assert.equal(flow[1].amount, 100 * W); assert.equal(addToFlow(flow, '2027-02', '변경', 0), flow); assert.equal(addToFlow(flow, '2099-01', '변경', W)[2].amount, 101 * W);
// 늦음: 1억, 연 3.65% → 하루 1만원. 유지비 월 30.4만(하루 1만) + 달 단위 임대 10만
const keep = [{ month: 304000, whole: false }, { month: 100000, whole: true }]; let r = delayCost(14, { balance: 1e8, rate: 3.65, keep }); near(r.interest, 140000); near(r.site, 240000); near(r.total, 380000); r = delayCost(56, { balance: 1e8, rate: 3.65, keep }); near(r.interest, 560000); near(r.site, 760000); near(delayCost(28, {}).total, 0);

// 진짜 집으로: 돈의 합이 맞는가
for (const mode of ['직영', '도급']) { const q = defaultProject(); q.ext.budget = { mode }; const d = derive(q), b = computeBOQ(q, d), c = computeCost(q, d, b), t = computeSchedule(q, d, { startDate: '2027-01-04' }), f = cashFlow(c, b, t, orderPlan), out = f.reduce((s, m) => s + m.amount, 0);
  assert(f.some(m => m.key === lastWorkMonth(t))); for (const [own, limit, first] of [[1e8, 5e7, 0], [5e7, 3e8, 1e8], [0, 0, 0]]) { p = fundPlan({ flow: f, own, limit, rate: 5, first }); near(own + p.balance + p.short, out + p.interest + p.left, 1); p.rows.forEach(x => { near(x.cash + x.draw + x.miss, x.need, 1); assert(x.left >= 0 && x.balance <= limit + .01); }); }
  const k = upkeep(c, b); assert.deepEqual(k.map(x => x.id), mode === '직영' ? ['running', 'tmp-toilet', 'tmp-container'] : ['running']); near(k[0].month, mode === '직영' ? 7e5 : 2e5, 1); if (k[1]) near(k[1].month, 165000); }
console.log('자금 계획 통과');
