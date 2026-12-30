// node test/lift.mjs : 엘리베이터 — 전 층 같은 자리, 바닥 구멍, 도면·법·돈·공정·서류 반영, 빼면 사라짐
import assert from 'assert';
import { defaultProject, derive, ROOM_TYPES } from '../js/core/model.js'; import { TEMPLATES } from '../js/data/templates.js'; import { addFloor, clone } from '../js/plan/geom.js'; import { raisePlans } from '../js/plan/upstairs.js';
import { addLift, removeLift } from '../js/plan/lift.js'; import { LIFT, hasLift, liftOf, liftShafts, liftHoles } from '../js/engine/lift.js'; import { computeBOQ } from '../js/engine/boq.js'; import { computeCost } from '../js/engine/cost.js'; import { computeSchedule } from '../js/engine/schedule.js';
import { checkRules, permitPath } from '../js/engine/rules.js'; import { checkStructure } from '../js/engine/structure.js'; import { floorHoles } from '../js/export/solid.js'; import { buildIFC } from '../js/export/ifc.js'; import { planDXF } from '../js/drawings/dxf.js'; import { allSheets } from '../js/drawings/index.js';
import { docContext, judgeDocs } from '../js/data/docs.js'; import { baselines } from '../js/team/scope.js'; import { mine } from '../js/build/logic.js';
const grow = (T, n) => { const p = defaultProject(); if (T) p.house = clone(T.house); while (p.house.floors.length < n) addFloor(p.house.floors, 'copy'); return p; };
const LIFTY = /^lift-/, bad = /NaN|undefined|Infinity/, state = (p, d) => { const b = computeBOQ(p, d), c = computeCost(p, d, b), t = computeSchedule(p, d); return { b, c, t, docs: judgeDocs(docContext(p, d, permitPath(p, d))), rules: checkRules(p, d) }; };
const docOn = (S, id) => S.docs.find(x => x.id === id).state === 'need';

function full(p, name) {
  const n = p.house.floors.length, before = clone(p), d0 = derive(p), w0 = d0.warnings.length, R = addLift(p); assert.deepEqual(p, before, '원본은 그대로'); if (!R.ok) return assert(R.why, `${name}: 못 놓으면 까닭을 말해`), false;
  p.house.floors = R.floors; const d = derive(p), L = p.house.floors.map(f => f.rooms.filter(r => r.type === 'lift')), s = liftOf(d);
  assert(L.every(l => l.length === 1), `${name}: 층마다 하나`); assert(L.every(([r]) => ['x', 'y', 'w', 'h'].every(k => r[k] === L[0][0][k])), `${name}: 전 층 같은 자리`);
  assert(d.warnings.length <= w0, `${name}: 새 경고 ${JSON.stringify(d.warnings)}`); assert(s.full && s.stops.length === n && s.stops.every(v => v.doors.length), `${name}: 층마다 문`);
  assert(s.I.w >= LIFT.inner - 1 && s.I.h >= LIFT.inner - 1, `${name}: 안쪽 크기 ${s.I.w}×${s.I.h}`);
  floorHoles(d).forEach((h, i) => assert.equal(liftHoles(d, i).length, i ? 1 : 0, `${name}: ${i + 1}층 구멍`) || assert(!i || h.some(r => Math.abs(r.x - s.I.x) < 1 && Math.abs(r.w - s.I.w) < 1)));
  const S = state(p, d), ids = S.b.map(i => i.id).filter(i => LIFTY.test(i)); for (const k of ['lift-dig', 'lift-pit', 'lift-pitwp', 'lift-shaft', 'lift-power', 'lift-machine', 'lift-trim']) assert(ids.includes(k), `${name}: 물량 ${k}`);
  assert(S.c.liftYear > 0 && S.c.groups.find(g => g.id === 'lift')); assert(S.t.some(t => t.id === 'n_lift') && S.t.some(t => t.id === 'z_lift')); assert(['lift-report', 'lift-check', 'lift-keep'].every(k => docOn(S, k)), `${name}: 서류`); assert(S.rules.some(r => r.id === 'lift-check'));
  assert(!bad.test(JSON.stringify([S.b, S.t, S.rules])), `${name}: 숫자`); assert(baselines(p, d).lift.items.some(i => i.material > 0)); assert(mine('엘리베이터 피트 만들기', p, d));
  const Q = removeLift(p); assert(Q.ok); const q = clone(p); q.house.floors = Q.floors; const e = derive(q), Z = state(q, e); assert(!hasLift(q) && !liftShafts(e).length); assert(!Z.b.some(i => LIFTY.test(i.id)) && !Z.c.groups.some(g => g.id === 'lift') && !Z.c.liftYear && !Z.t.some(t => /lift/.test(t.id)) && !docOn(Z, 'lift-report') && !Z.rules.some(r => r.id === 'lift-check'), `${name}: 빼면 사라져`);
  assert(e.warnings.length <= w0, `${name}: 뺀 뒤 경고`); assert(Z.c.total < S.c.total && !mine('엘리베이터 피트 만들기', q, e)); return p;
}
// 기본집 2~5층은 꼭 된다. 벽돌집은 벽이 두꺼워 자리가 없으면 까닭을 말한다
let kept; for (const sys of ['목구조', '철근콘크리트', '경량철골', '조적']) { let q = defaultProject(); q.house.system = sys; for (let n = 2; n <= 5; n++) {
  const u = raisePlans(q); assert(u.plans.length, `기본집 ${sys} ${n}층`); q = { ...q, house: { ...q.house, floors: u.plans[0].floors } }; assert.equal(q.house.floors.length, n); const p = full(clone(q), `기본 ${sys} ${n}층`); assert(p || sys === '조적', `기본 ${sys} ${n}층에 못 놓았어`); if (n === 5 && sys === '목구조') kept = p; } }
console.log('통과 기본집 2~5층');
// 견본: 윗층 만들기로 2층, 그걸 그대로 쌓아 5층. 자리가 없는 집은 까닭이 나온다
let ok = 0; const no = [], done = []; for (const T of TEMPLATES) { let p = grow(T, 1); if (p.house.floors.length < 2) { const u = raisePlans(p); if (!u.plans.length) { no.push(T.id + ' 윗층 없음'); continue; } p = { ...p, house: { ...p.house, floors: u.plans[0].floors } }; }
  for (const n of [p.house.floors.length, 5]) { while (p.house.floors.length < n) addFloor(p.house.floors, 'copy'); full(clone(p), `${T.id} ${n}층`) ? ok++ : no.push(`${T.id}-${n}`); } }
console.log('통과 견본', ok, '못 놓음', no.join(', ') || 0); assert(ok >= no.length * 2);
{ // 도면·내보내기
  const d = derive(kept), S = allSheets(kept, d); assert(S.some(s => s.id === 'sec-lift')); for (const s of S) assert(!bad.test(typeof s.svg === 'function' ? s.svg() : s.svg || ''), s.title);
  const f = buildIFC(kept, d); assert.equal(f.stats.storeys, 5); assert(!bad.test(f.text) && !f.skipped.length, f.skipped.join()); assert(kept.house.floors.every(v => !bad.test(planDXF(kept, d, v.id))));
  console.log('통과 도면', S.length, 'IFC', JSON.stringify(f.stats)); }
{ // 높은 집 경고와 층마다 느는 돈·공기
  let was = 0, days = 0; for (const n of [1, 2, 3, 4, 5]) { const p = grow(null, n), d = derive(p), c = computeCost(p, d), t = Math.max(...computeSchedule(p, d).map(x => x.end instanceof Date ? +x.end : x.ef ?? 0)); assert(c.total > was); assert(t >= days); was = c.total; days = t; const w = checkStructure(p, d).items?.find(i => i.id === 'story-scope') ?? checkStructure(p, d).find?.(i => i.id === 'story-scope'); assert.equal(!!w && w.status === 'fail', n >= 4, `${n}층 목구조 경고`); }
  console.log('통과 층수에 따른 돈·공기·구조 경고'); }
