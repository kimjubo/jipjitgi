// node test/team.mjs : 공종 묶음이 물량표를 빠짐없이 한 번씩 담는지, 견적 맞추기, 일당 세금, 검토 요청서
import assert from 'assert';
import { defaultProject, derive } from '../js/core/model.js'; import { computeBOQ } from '../js/engine/boq.js'; import { computeCost } from '../js/engine/cost.js'; import { computeSchedule } from '../js/engine/schedule.js'; import { checkRules, permitPath } from '../js/engine/rules.js'; import { checkStructure } from '../js/engine/structure.js'; import { checkEnergy } from '../js/engine/energy.js';
import { baselines, TRADES, NOT_TRADE } from '../js/team/scope.js'; import * as C from '../js/team/compare.js'; import { packInit, packageHTML, packageText, areaRows, firstMessage } from '../js/team/package-doc.js'; 
globalThis.window ??= {}; const { evaluate } = await import('../js/team/people.js');
for (const sys of ['목구조', '철근콘크리트', '경량철골', '조적']) for (const roof of ['박공', '외쪽', '평지붕']) for (const floors of [1, 2]) {
  const p = defaultProject(); p.house.system = sys; p.house.roof.type = roof; p.site.slopePct = 20; if (roof === '평지붕') { p.site.water = '지하수'; p.site.sewer = '공공하수도'; p.site.landCategory = '전'; }
  if (floors === 2) { const f = structuredClone(p.house.floors[0]); f.id = 'f2'; f.name = '2층'; f.rooms.splice(0, 3); p.house.floors.push(f); } // L자 2층
  const d = derive(p), boq = computeBOQ(p, d), base = baselines(p, d), seen = new Map();
  for (const t of TRADES) if (t.id !== 'all') for (const i of base[t.id].items) for (const r of i.rows) seen.set(r.id, (seen.get(r.id) || 0) + 1);
  assert.deepEqual(boq.filter(i => seen.get(i.id) !== 1 && !NOT_TRADE.includes(i.id)).map(i => i.id), []);
  const cost = computeCost(p, d, boq), path = permitPath(p, d), tasks = computeSchedule(p, d), ev = evaluate({ project: p, d, cost, boq, base, path, mode: cost.options.mode });
  assert(ev.every(e => !e.cost || e.cost[0] > 0 && e.cost[0] < e.cost[1])); for (const t of TRADES) { const r = C.defaultPay(t.id, tasks); assert.equal(r.reduce((s, x) => s + x.pct, 0), 100); assert(r.every((x, i) => !i || !x.due || !r[i - 1].due || x.due >= r[i - 1].due)); }
  const x = { project: p, d, pack: { ...packInit(), family: '<img src=x onerror=1>' }, boq, cost, path, mode: cost.options.mode, rules: checkRules(p, d), structure: checkStructure(p, d), energy: checkEnergy(p, d), sheets: [{ no: 'A-1', title: '<b>', scale: '1:50', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }], date: '2026.12.30' }, html = packageHTML(x), all = html + packageText(x) + firstMessage(x) + areaRows(d);
  assert(!/undefined|NaN|\[object/.test(all), all.match(/.{40}(undefined|NaN|\[object)/)?.[0]); assert(!html.includes('<img src=x') && html.includes('data:image/svg+xml'));
}
const base = { items: [{ k: 'a', name: 'A', material: 1e6, labor: 1e6, rows: [] }, { k: 'b', name: 'B', material: 5e5, labor: 5e5, rows: [] }], total: 3e6 }, near = (a, b) => assert(Math.abs(a - b) < 1, `${a} != ${b}`);
near(C.normalize({ amount: 2e6, vat: 'ex', mode: 'all', items: { a: { st: 'in' }, b: { st: 'out' } } }, base).total, 3.3e6); // 220만 + B 110만
near(C.normalize({ amount: 1.1e6, vat: 'in', mode: 'labor', items: { a: { st: 'in' }, b: { st: 'in' } } }, base).total, 2.75e6); // 110만 + 자재 165만
assert(C.normalize({ amount: 1e6, vat: 'in', mode: 'all', items: {} }, base).blind);
assert.deepEqual([C.dayTax(2e5, 7).income, C.dayTax(2e5, 7).local], [9450, 940]); assert.equal(C.dayTax(1.5e5, 20).income, 0); assert.equal(C.dayTax(1.8e5, 1).income, 0); // 국세청 예시와 같음
console.log('team ok');
