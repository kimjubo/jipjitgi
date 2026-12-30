// node test/changes.mjs : 변경 장부 합계, 합의서, 준 돈과 공정률 견주기, 보증서 점검. 기대값은 손계산
import assert from 'assert';
import { defaultProject, derive } from '../js/core/model.js'; import { computeSchedule } from '../js/engine/schedule.js';
import { changeTotals, pendingTotals, approvedBefore, missing, newChange, ofTrade } from '../js/team/changes.js'; import { changeBlocks } from '../js/team/change-doc.js'; import { toHTML, toText } from '../js/docs/render.js';
import { payProgress, paySteps, tradeTasks } from '../js/team/paycheck.js'; import { defaultPay } from '../js/team/compare.js'; import { bondWarnings } from '../js/team/bonds.js'; import { TRADES } from '../js/team/scope.js';
const C = o => ({ ...newChange(o.id, '2026-05-01'), what: '창', why: '빛', ...o });
const ext = { list: [C({ id: 'a', amount: 3300000, days: 3, state: 'ok', okOn: '2026-05-02', proof: 'sign' }), C({ id: 'b', amount: -1100000, days: 0, state: 'ok', okOn: '2026-05-03', proof: 'msg' }), C({ id: 'c', amount: 5000000, days: 10 }), C({ id: 'd', amount: null }), C({ id: 'e', amount: 9e9, days: 99, state: 'no' }), C({ id: 'f', amount: 200000, days: 1, state: 'ok', okOn: '2026-05-03', trade: 'elec', proof: 'sign' })] };
assert.deepEqual(changeTotals(ext), { amount: 2400000, days: 4, count: 3 }); // 330-110+20만, 3+0+1일
assert.deepEqual(pendingTotals(ext), { amount: 5000000, days: 10, count: 2, unknown: 1 });
for (const x of [undefined, {}, { list: [] }, { list: [null] }]) assert.deepEqual(changeTotals(x), { amount: 0, days: 0, count: 0 });
assert.equal(changeTotals(ofTrade(ext, 'elec')).amount, 200000);
assert.equal(approvedBefore(ext, ext.list[1]).amount, 3300000); assert.equal(approvedBefore(ext, ext.list[0]).count, 0); assert.equal(approvedBefore(ext, ext.list[2]).amount, 2200000);
assert.deepEqual(missing(newChange('x')), ['날짜', '무엇을', '왜', '금액(그대로면 0)', '날수(그대로면 0)', '글로 남긴 증거']); assert.deepEqual(missing(ext.list[1]), []);

const doc = (change, contract, before) => changeBlocks({ change, project: { name: '우리 집', owner: '', address: '' }, trade: '골조', contract, before, date: '2026-05-04' });
const t = toText(doc({ ...ext.list[2], what: '<b>창</b>' }, 100000000, { amount: 2200000, days: 3, count: 2 }));
assert(t.includes('변경 후 계약금액 | 107,200,000원') && t.includes('증액 금 오백만원정 (5,000,000원') && t.includes('10일 연장') && /도급인\(갑\)/.test(t) && /수급인\(을\)/.test(t)); // 1억+220만+500만
assert(toText(doc(ext.list[1], 100000000, { amount: 0, days: 0, count: 0 })).includes('감액 금 일백일십만원정')); assert(!toHTML('x', doc({ ...ext.list[2], what: '<b>창</b>' }, null, { amount: 0, days: 0, count: 0 })).includes('<b>창'));
assert(!/undefined|NaN|null/.test(toText(doc(newChange('x'), null, { amount: 0, days: 0, count: 0 }))));

for (const sys of ['목구조', '철근콘크리트', '경량철골', '조적']) {
  const p = defaultProject(); p.house.system = sys; const tasks = computeSchedule(p, derive(p)), iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (const { id } of TRADES) {
    if (['window', 'furn', 'temp', 'lift'].includes(id)) { assert(payProgress({ trade: id, tasks, total: 1e8, paid: 1e8 }).skip); continue; }
    assert(tradeTasks(tasks, id).length, sys + id); const st = paySteps(tasks, id); assert.equal(st[0].need, 0); assert.equal(st.at(-1).cum, 100);
    // 계획대로 짓고 기본 지급표대로 주면 어느 시점에도 경고가 없어야 한다. 한 단계씩 당겨 주면 잡아야 한다
    if (!['all', 'earth', 'frame'].includes(id)) { assert.deepEqual(st, [{ need: 0, cum: 10 }, { need: 50, cum: 50 }, { need: 100, cum: 90 }, { need: 100, cum: 100 }]); continue; }
    let cum = 0; defaultPay(id, tasks).forEach((r, i, rows) => { cum += r.pct; if (!i || !r.due) return; const records = Object.fromEntries(tasks.filter(t => +t.end <= +r.due).map(t => [t.id, { start: iso(t.start), end: iso(t.end) }])), date = iso(r.due);
      assert.equal(payProgress({ trade: id, tasks, records, total: 1e8, paid: cum * 1e6, date }).level, 'ok', `${sys} ${id} ${r.name}`);
      if (st[i + 1]?.need > st[i].need + 15 && rows[i + 1].pct > 10) assert.equal(payProgress({ trade: id, tasks, records, total: 1e8, paid: (cum + rows[i + 1].pct) * 1e6, date }).level, 'fail', `${sys} ${id} ${r.name} 당김`); });
  }
  const none = payProgress({ trade: 'all', tasks, records: {}, total: 1e8, paid: 3e7 }); assert.equal(none.level, 'fail'); assert.equal(none.overAmount, 2e7); assert.equal(none.recorded, false); // 30%-계약금 10%=2천만
  assert.equal(payProgress({ trade: 'all', tasks, records: {}, total: 1e8, paid: 1e7 }).level, 'ok'); assert.equal(payProgress({ trade: 'all', tasks, records: {}, total: 1e8, paid: 0 }).level, 'none'); assert(payProgress({ trade: 'all', tasks: [], total: 1e8, paid: 1 }).skip);
}
const B = { got: true, amount: 1e7, until: '2027-01-10', real: true }, X = { today: '2026-06-01', end: '2026-12-20', first: 2e7 }, lv = (k, b, x = X) => bondWarnings(k, b, x).map(w => w.level);
assert.deepEqual(lv('contract', B), []); assert.deepEqual(lv('contract', { ...B, until: '2026-12-01' }), ['warn']); assert.deepEqual(lv('contract', { ...B, until: '2026-05-31' }), ['fail']);
assert(bondWarnings('advance', B, X)[0].text.includes('1,000만원은 못 지켜')); assert.deepEqual(lv('advance', undefined), ['warn']); assert.deepEqual(lv('advance', undefined, { ...X, first: 0 }), []);
assert.deepEqual(lv('defect', { ...B, until: '2026-12-20' }), ['fail']); assert.deepEqual(lv('defect', B), []); assert.deepEqual(lv('defect', undefined, { ...X, lastPaid: true }), ['warn']); assert.deepEqual(lv('contract', { ...B, real: false }), ['warn']); assert.deepEqual(lv('escrow', { got: true, amount: 1e7 }), []);
{ // 골조 계약: 콘크리트·조적은 공정표에 '토대 도착' 같은 시점이 없어도 일 안 하고 준 돈을 잡아야 한다. 다른 일이 늦어졌을 때 제때 준 돈은 헛경고가 없어야 한다
  for (const sys of ['목구조', '철근콘크리트', '조적']) { const p = defaultProject(); p.house.system = sys; assert.equal(payProgress({ trade: 'frame', tasks: computeSchedule(p, derive(p)), records: {}, total: 1e8, paid: 85e6 }).level, 'fail', sys + ' 골조'); }
  const p = defaultProject(), d = derive(p), iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; p.meta.startDate = '2027-03-02'; p.ext.schedule = { records: { m_elec: { delay: 40 } } };
  const real = computeSchedule(p, d, { today: '2027-03-02' }), seal = real.find(t => t.id === 'e_unscaf').end, records = Object.fromEntries(real.filter(t => +t.start <= +seal).map(t => [t.id, { start: iso(t.start), ...(+t.end <= +seal && { end: iso(t.end) }) }])); p.ext.schedule = { records };
  assert.equal(payProgress({ trade: 'all', tasks: computeSchedule(p, d, { today: iso(seal) }), records, total: 1e8, paid: 75e6, date: iso(seal) }).level, 'ok', '전기가 늦어도 외장 끝 돈은 제때'); }
console.log('changes ok');
