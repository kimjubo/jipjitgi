// node test/plan-engine.mjs — 평면 편집 순수 함수 점검
import assert from 'assert';
import { defaultProject, derive } from '../js/core/model.js';
import * as G from '../js/plan/geom.js';
import { reviewPlan } from '../js/plan/advice.js';
import { doorSwing } from '../js/drawings/plan-parts.js';
const S = '목구조', P = () => defaultProject(), warn = p => derive(p).warnings.map(w => w.msg);
const show = p => { const r = reviewPlan(p, derive(p)); console.log(r.items.map(i => `${i.level} ${i.title}`), '통과', r.passed.length, '/', r.total); return r; };
{ const p = P(); show(p); }
{ // 방 이동: 딸린 창이 같이 간다
  const p = P(), f = p.house.floors[0]; G.moveRoom(p.house.floors, 0, 'r10', 500, 300, S); const o = f.openings.find(o => o.id === 'w3'); assert.deepEqual([o.x, o.y], [11150, 8100]); assert.deepEqual(warn(p), []); }
{ // 벽 끌기: 거실·안방 사이 벽을 동쪽으로 600
  const p = P(), F = p.house.floors, a0 = derive(p).areas.gross, run = G.wallRun(F[0], 'v', 3900, 4000, 5000); assert.equal(G.pushWall(F, 0, run, 4500, S), 600);
  const r = id => F[0].rooms.find(v => v.id === id); assert.equal(r('r4').w, 4500); assert.equal(r('r6').x, 4500); assert.equal(r('r2').w, 2100); assert.equal(F[0].openings.find(o => o.id === 'd5').x, 4500);
  assert.equal(derive(p).areas.gross, a0); assert.deepEqual(warn(p), []); }
{ // 한 줄 전체
  const p = P(), F = p.house.floors, run = G.wallRun(F[0], 'v', 3900, 4000, 5000, true); G.pushWall(F, 0, run, 4500, S); assert.equal(F[0].rooms.find(r => r.id === 'r2').w, 2700); assert.deepEqual(warn(p), []); }
{ // 벽 한계: 최소 600
  const p = P(), F = p.house.floors, run = G.wallRun(F[0], 'v', 3900, 4000, 5000); G.pushWall(F, 0, run, 99999, S); assert.ok(F[0].rooms.every(r => r.w >= 600)); }
{ // 줄이면 창이 안으로 당겨진다
  const p = P(), F = p.house.floors; G.resizeRoom(F, 0, 'r10', 'E', { x: 11600 }, S); const o = F[0].openings.find(o => o.id === 'w3'); assert.equal(o.x, 10650 + 0 > 10700 ? 10700 : 10650); assert.equal(F[0].openings.find(o => o.id === 'w9').x, 11600); }
{ // 새 방은 안 겹친다, 문 자동
  const p = P(), F = p.house.floors; for (const t of ['bed', 'bath', 'storage', 'stairs', 'living']) { const [w, h] = G.ROOM_SIZE[t], at = G.freeSpot(F[0], w, h); const r = G.addRoom(F, 0, t, at); const o = G.autoDoor(F[0], r.id, S); if (o) F[0].openings.push(o); }
  assert.deepEqual(warn(p).filter(w => /겹침|벽 위/.test(w)), []); }
{ // 층 추가, 계단 연동 이동
  const p = P(), F = p.house.floors, at = G.freeSpot(F[0], 2100, 3600), st = G.addRoom(F, 0, 'stairs', at); G.addFloor(F, 'copy'); assert.equal(F[1].rooms.length, F[0].rooms.length); G.moveRoom(F, 0, st.id, 100, 0, S); assert.equal(F[1].rooms.find(r => r.type === 'stairs').x, at.x + 100); console.log('2층'); show(p);
  G.removeFloor(F, 0); assert.equal(F[0].name, '1층'); const q = P(); G.addFloor(q.house.floors, 'small'); show(q); }
for (const how of ['x', 'y', 'r']) { // 뒤집기 4·2번이면 원래대로, 경고 없음, 문 방향 보존
  const p = P(), a = JSON.stringify(p.house), sw = p => derive(p).floors[0].walls.flatMap(w => w.openings.filter(o => o.kind === 'door').map(o => o.id + doorSwing(o, w, derive(p).floors[0]).into)).sort().join(); const s0 = sw(p);
  for (let i = 0; i < (how === 'r' ? 4 : 2); i++) { G.transformHouse(p, how, doorSwing); assert.deepEqual(warn(p), []); assert.equal(sw(p), s0); }
  const n = JSON.parse(a); assert.deepEqual(p.house.floors[0].rooms, n.floors[0].rooms); assert.deepEqual(p.house.floors[0].openings.map(o => [o.x, o.y, o.dir]), n.floors[0].openings.map(o => [o.x, o.y, o.dir])); }
{ const p = P(); let t = performance.now(); for (let i = 0; i < 50; i++) derive(p); console.log('derive ms', (performance.now() - t) / 50); t = performance.now(); for (let i = 0; i < 20; i++) reviewPlan(p, derive(p)); console.log('review ms', (performance.now() - t) / 20); }
{ // 모든 '고치기'가 문제를 줄인다
  const p = P(), f = p.house.floors[0]; f.openings = f.openings.filter(o => !['d1', 'd4', 'w3', 'w6'].includes(o.id)); let r = show(p); for (const it of r.items.filter(i => i.fix)) assert.ok(it.fix.run(p), it.title); console.log('고친 뒤'); show(p); assert.ok(!reviewPlan(p, derive(p)).items.some(i => /채광|문이 없어/.test(i.title) && i.fix)); }
{ const p = P(); G.addFloor(p.house.floors, 'copy'); let r = reviewPlan(p, derive(p)); r.items.find(i => /계단이 없어/.test(i.title)).fix.run(p); console.log('2층 복사 + 계단 자동'); show(p); }
console.log('ok');
