// node test/upstairs.mjs [견본id,…] — 모든 견본에 위층 안을 만들어 검사. 1→5층 연속으로도, 한 번에 5층도 온전한지 본다
import assert from 'assert'; import { TEMPLATES } from '../js/data/templates.js';
import { derive, defaultProject, MAX_FLOORS } from '../js/core/model.js'; import { reviewPlan } from '../js/plan/advice.js'; import { raisePlans, highNotes } from '../js/plan/upstairs.js'; import { centerOnSite, clone } from '../js/plan/geom.js'; import { addLift } from '../js/plan/lift.js'; import { floorCap } from '../js/site/capacity.js';
const key = i => i.id.replace(/-\d+$/, '') + '|' + i.title, bad = (p, d) => reviewPlan(p, d).items.filter(i => i.level !== 'tip').map(key);
/** 모든 방에 드나들 길: 1층 현관에서 문·트임·계단을 따라 닿나 */
function reach(p, d) { const seen = new Set(), first = d.floors[0].rooms.find(r => r.type === 'entry') || d.floors[0].rooms[0], q = [[0, first.id]]; seen.add(first.id);
  while (q.length) { const [fi, id] = q.pop(), f = d.floors[fi], go = (i, n) => { if (n && !seen.has(n)) { seen.add(n); q.push([i, n]); } }; f.walls.forEach(w => { if (w.rooms.includes(id) && w.openings.some(o => o.kind !== 'window')) w.rooms.forEach(n => go(fi, n)); });
    const r = f.rooms.find(v => v.id === id); if (r.type === 'stairs') for (const j of [fi - 1, fi + 1]) d.floors[j]?.rooms.filter(v => v.type === 'stairs' && Math.abs(v.x - r.x) < 1 && Math.abs(v.y - r.y) < 1 && Math.abs(v.w - r.w) < 1 && Math.abs(v.h - r.h) < 1).forEach(v => go(j, v.id)); }
  return d.floors.flatMap(f => f.rooms).filter(r => r.type !== 'void' && !seen.has(r.id)).map(r => r.name); }
function sound(v, was, n, to, tag) {
  const { project: p, d } = v, seen = new Set(bad(was, derive(was))); assert.equal(d.floors.length, to, tag + ' 층수'); assert.deepEqual(d.warnings.map(w => w.msg), [], tag + ' 경고'); assert.deepEqual(bad(p, d).filter(k => !seen.has(k)), [], tag + ' 평면 점검'); assert.ok(d.floors.every(f => !f.orphans.length), tag + ' 떠돌이 개구부'); assert.deepEqual(reach(p, d), [], tag + ' 못 가는 방');
  for (let i = n; i < to; i++) { const f = d.floors[i], low = d.floors[i - 1]; assert.ok(f.rooms.some(r => r.type === 'bath') && f.rooms.some(r => ['bed', 'master'].includes(r.type)), tag + ' 침실·욕실'); assert.equal(f.loops.length, 1); // 허공 0: 위층 방마다 아래층 방이 받친 넓이를 합친다
    for (const r of f.rooms) { const held = low.rooms.reduce((s, q) => s + Math.max(0, Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x)) * Math.max(0, Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y)), 0); assert.ok(held > r.w * r.h * .999, `${tag} ${r.name} 허공`); } }
  const ids = p.house.floors.flatMap(f => [f.id, ...f.rooms.map(r => r.id), ...f.openings.map(o => o.id)]); assert.equal(new Set(ids).size, ids.length, tag + ' id 겹침'); const names = p.house.floors.flatMap(f => f.rooms.map(r => r.name)), twice = l => l.length - new Set(l).size; assert.equal(twice(names), twice(was.house.floors.flatMap(f => f.rooms.map(r => r.name))), tag + ' 이름 겹침 ' + names);
  assert.ok(v.stairFrom && v.rooms.length && v.area > 10 && Array.isArray(v.warns)); assert.ok(v.d.edges.every(e => e.setback >= 0), tag + ' 대지 밖');
}
const only = process.argv[2]?.split(','), list = [{ id: 'default', house: defaultProject().house }, ...TEMPLATES].filter(t => !only || only.includes(t.id)); let made = 0;
for (const t of list) {
  const p = { ...defaultProject(), house: clone(t.house) }; if (derive(p).edges.some(e => e.setback < 500)) centerOnSite(p); const n = p.house.floors.length, keep = JSON.stringify(p), r = raisePlans(p); assert.equal(JSON.stringify(p), keep, t.id + ' 원본이 바뀜');
  assert.ok(r.plans.length || r.why.length, t.id + ' 안도 이유도 없음'); if (r.plans.length < 3) assert.ok(r.why.length, t.id + ' 안이 모자란 까닭'); r.plans.forEach(v => sound(v, p, n, n + 1, `${t.id}/${v.id}`)); made += r.plans.length; for (let i = 1; i < r.plans.length; i++) assert.ok(r.plans[i].area < r.plans[i - 1].area, t.id + ' 안 크기 순서');
  let q = p; const steps = []; while (q.house.floors.length < MAX_FLOORS) { const k = q.house.floors.length, s = raisePlans(q); assert.ok(s.plans.length, `${t.id} ${k + 1}층에서 막힘: ${s.why}`); s.plans.forEach(v => sound(v, q, k, k + 1, `${t.id} ${k + 1}층/${v.id}`)); steps.push(s.plans.length); q = s.plans[0].project; }
  const cap = raisePlans(q); assert.equal(cap.plans.length, 0); assert.match(cap.why[0], new RegExp(MAX_FLOORS + '층까지')); assert.ok(highNotes(q, derive(q), floorCap).some(v => v.kind === 'bad'), '관리지역 5층은 층수 제한에 걸려야');
  const all = raisePlans(p, { target: MAX_FLOORS }); assert.ok(all.plans.length, `${t.id} 한 번에 5층: ${all.why}`); all.plans.forEach(v => sound(v, p, n, MAX_FLOORS, `${t.id} 한 번에/${v.id}`)); console.log(t.id, `안 ${r.plans.length}`, '차례로', steps.join(' '), '한 번에', all.plans.length, r.plans.length < 3 ? r.why.join(' ') : '');
}
for (const id of ['two34', 'free28', 'couple20']) { // 엘리베이터가 있으면 같은 자리로 이어 올린다
  const t = TEMPLATES.find(v => v.id === id), p0 = { ...defaultProject(), house: clone(t.house) }; centerOnSite(p0); const two = p0.house.floors.length > 1 ? p0 : raisePlans(p0).plans[0].project, l = addLift(two); if (!l.ok) { console.log(id, '엘리베이터 자리 없음:', l.why); continue; }
  const p = { ...two, house: { ...two.house, floors: l.floors } }, r = raisePlans(p, { target: 4 }); assert.ok(r.plans.length, `${id} 엘리베이터: ${r.why}`); for (const v of r.plans) { sound(v, p, p.house.floors.length, 4, `${id} 엘리베이터/${v.id}`); const L = v.project.house.floors.map(f => f.rooms.find(q => q.type === 'lift')); assert.ok(L.every(q => q && ['x', 'y', 'w', 'h'].every(k => q[k] === L[0][k])), id + ' 승강로가 끊김'); } console.log(id, '엘리베이터 이어 올리기', r.plans.length); }
{ const p = defaultProject(); p.house.floors[0].rooms = []; p.house.floors[0].openings = []; const r = raisePlans(p); assert.equal(r.plans.length, 0); assert.match(r.why.join(), /비었어/); }
console.log(`위층 올리기 통과. 견본 ${list.length}개, 안 ${made}개`);
