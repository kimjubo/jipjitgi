// node test/progress.mjs — 공정률 손계산 대조
import assert from 'node:assert/strict';
import { plannedProgress as P, actualProgress as A, progressNow, stageProgress, progressCurve, finishForecast, weightOf, hasRecords } from '../js/engine/progress.js';
import { computeSchedule } from '../js/engine/schedule.js'; import { defaultProject, derive } from '../js/core/model.js';
const D = (m, d) => new Date(2027, m - 1, d), near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m}: ${a} ≠ ${b}`);
const T = (id, stage, planDays, a, b, cal = 'work') => ({ id, name: id, stage, planDays, days: planDays, cal, planStart: D(3, a), planEnd: D(3, b), start: D(3, a), end: D(3, b) });
// 무게: a 4 + b 6 = 10. 양생·관청·준비는 0
const ts = [T('p', 'prep', 30, 1, 1), T('a', 'site', 4, 1, 4), T('c', 'foundation', 7, 5, 11, 'cure'), T('b', 'frame', 6, 12, 17), T('o', 'civil', 9, 1, 9, 'office')];
assert.deepEqual(ts.map(weightOf), [0, 4, 0, 6, 0]);
near(P(ts, new Date(2027, 1, 28)), 0, '시작 전'); near(P(ts, D(3, 1)), 10, '첫날 1/4×4/10'); near(P(ts, D(3, 4)), 40, 'a 끝'); near(P(ts, D(3, 11)), 40, '양생 중엔 안 오름'); near(P(ts, '2027-03-14'), 70, 'b 3/6'); near(P(ts, D(3, 30)), 100, '끝');
near(A(ts, {}, D(3, 14)), 0, '기록 없음');
near(A(ts, { a: { start: '2027-03-01', end: '2027-03-08' } }, D(3, 4)), 20, 'a 8일 중 4일 → 절반'); near(A(ts, { a: { start: '2027-03-01', end: '2027-03-08' } }, D(3, 14)), 40, 'a 완료');
near(A(ts, { a: { end: '2027-03-08' } }, D(3, 7)), 0, '시작일 모르면 끝난 날에 오름');
const r = { a: { start: '2027-03-01', end: '2027-03-04' }, b: { start: '2027-03-13' } };
near(A(ts, r, D(3, 14)), 60, 'b 2/6 → 40+20'); near(A(ts, r, D(3, 30)), 90, '끝냄 없으면 5/6까지 → 40+50');
near(A(ts, { b: { start: '2027-03-12', delay: 6 } }, D(3, 14)), 15, '6+6=12일 중 3일 → 6/10×1/4'); near(A(ts, { b: { start: '2027-03-12', days: 12 } }, D(3, 14)), 15, '기간 12일로 고침');
near(A(ts, { c: { start: '2027-03-05', end: '2027-03-11' } }, D(3, 14)), 0, '양생 완료는 0');
const n = progressNow(ts, r, D(3, 14)); assert.deepEqual([n.plan, n.actual, n.gap, n.late], [70, 60, -10, true]);
// 양생 c가 3일 밀려 b도 3일 밀림 → 까닭은 c 하나(b는 기다리는 중). 주공정 아닌 o가 5일 밀려도 c가 먼저
const move = (t, k, deps, critical) => ({ ...t, end: new Date(+t.planEnd + k * 864e5), deps, critical }), ch = [move(ts[1], 0, []), move(ts[2], 3, ['a'], true), move(ts[3], 3, ['c'], true), move(ts[4], 5, ['a'], false)];
assert.deepEqual(progressNow(ch, { a: r.a }, D(3, 14)).causes.map(c => [c.id, c.days]), [['c', 3], ['o', 5]]);
const five = [T('x', 'site', 5, 1, 1), T('y', 'site', 95, 2, 20)]; assert.equal(progressNow(five, {}, D(3, 1)).late, false, '딱 5%p는 경고 아님'); assert.equal(progressNow(five, {}, D(3, 2)).late, true);
assert.deepEqual(stageProgress(ts, r, D(3, 14)).map(s => [s.id, Math.round(s.plan), Math.round(s.actual)]), [['site', 100, 100], ['frame', 50, 33]]);
const c = progressCurve(ts, r, D(3, 14)); assert.equal(c.plan.length, 18); assert.equal(c.actual.length, 15); near(c.plan[0].v, 0, '0에서 출발'); near(c.plan.at(-1).v, 100, '100에서 끝'); near(c.actual.at(-1).v, 60, '실제선 끝=오늘');
const f = finishForecast([{ ...ts[3], end: D(3, 20) }], 7); assert.deepEqual([+f.plan, +f.forecast, f.slip, f.added], [+D(3, 17), +D(3, 27), 10, 7]); assert.equal(finishForecast(ts, undefined).added, 0); assert.equal(finishForecast(ts, NaN).added, 0);
assert.equal(P([], D(3, 1)), 0); assert.equal(A([], null, D(3, 1)), 0); assert.equal(progressCurve([], {}), null); assert.equal(hasRecords({ a: { skip: true } }), false); assert.equal(hasRecords(r), true);
// 진짜 공정표: 계획은 줄지 않고 0→100, 계획대로 기록하면 계획과 같다
const p = defaultProject(); p.meta.startDate = '2027-01-04'; const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const real = computeSchedule(p, derive(p), { today: D(1, 4) }), cur = progressCurve(real, {}, D(1, 4)); cur.plan.forEach((q, i, a) => assert.ok(!i || q.v >= a[i - 1].v - 1e-9)); near(cur.plan.at(-1).v, 100, '실제 공정표 끝');
const rec = Object.fromEntries(real.map(t => [t.id, { start: iso(t.planStart), end: iso(t.planEnd) }])); for (const d of [D(5, 1), D(7, 1), D(9, 1)]) near(A(real, rec, d), P(real, d), '계획대로');
console.log('공정률 검사 통과');
