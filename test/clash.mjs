// node test/clash.mjs : 공사끼리 부딪힘. 문짝이 가리는 자리는 손으로 계산한 값과 비교
import assert from 'assert';
import { defaultProject, derive, SYSTEMS } from '../js/core/model.js'; import { computeSchedule } from '../js/engine/schedule.js'; import { STAGES } from '../js/data/stages.js'; import { CLASHES } from '../js/data/clash.js'; import { TEMPLATES } from '../js/data/templates.js';
import { clashFor, autoClash, leafCover, markClash, clashLeft, isLate, clashRows } from '../js/build/clash.js'; import { init } from '../js/build/logic.js';
assert.equal(new Set(CLASHES.map(c => c.id)).size, CLASHES.length); for (const c of CLASHES) assert(c.title && c.check && c.risk && c.who.length > 1 && STAGES.some(s => s.id === c.stage), c.id);
for (const c of CLASHES) assert(!/\d/.test(c.check + c.risk), c.id + ' 근거 없는 숫자'); 
const two = p => { const f = structuredClone(p.house.floors[0]); f.id = 'f2'; f.name = '2층'; p.house.floors.push(f); return p; }, ids = p => { const d = derive(p); return clashFor(p, d, computeSchedule(p, d)); };
for (const sys of Object.keys(SYSTEMS)) for (const n of [1, 2]) for (const roof of ['박공', '평지붕']) { const p = defaultProject(); p.house.system = sys; p.house.roof.type = roof; if (n > 1) two(p); const l = ids(p), has = id => l.some(c => c.id === id);
  assert(l.length >= 28 && l.length <= 40, sys + l.length); assert.deepEqual(l.filter(c => !c.due).map(c => c.id), []); // 모든 항목에 날짜
  assert.equal(has('stack-room'), n > 1); assert.equal(has('stair-hole'), n > 1); assert.equal(has('joist-drain'), n > 1 && /목|경량/.test(sys)); assert.equal(has('conduit-rebar'), sys === '철근콘크리트'); assert.equal(has('roof-drain'), roof === '평지붕'); assert.equal(has('brick-chase'), sys === '조적'); }
{ const p = defaultProject(); p.house.finishes.heating = '전기보일러 온수난방'; p.site.sewer = '공공하수도'; const l = ids(p).map(c => c.id); assert(!l.includes('flue-window') && !l.includes('septic-car') && l.includes('heat-bolt')); }
// 방 3×3m 하나, 북쪽 벽 가운데 방문 900. 왼쪽 경첩 1050 → 옆벽 안쪽 면까지 900보다 멀면 같은 벽 150~1050을 가린다
{ const p = defaultProject(), f = p.house.floors[0]; f.rooms = [{ id: 'h', name: '복도', type: 'hall', x: 0, y: 0, w: 3000, h: 1500 }, { id: 'b', name: '침실', type: 'bed', x: 0, y: 1500, w: 3000, h: 3000 }];
  f.openings = [{ id: 'd', kind: 'door', style: '여닫이문', x: 1500, y: 1500, dir: 'h', w: 900, h: 2100, sill: 0, flip: 0 }]; let F = derive(p).floors[0], w = F.walls.find(v => v.openings.length); const c = leafCover(F, w, w.openings[0])[0]; assert.deepEqual([c.room, c.side, c.a, c.b], ['b', 'N', 150, 1050]);
  f.openings[0].x = 700; F = derive(p).floors[0]; w = F.walls.find(v => v.openings.length); const c2 = leafCover(F, w, w.openings[0])[0], half = w.thick / 2; assert.deepEqual([c2.side, c2.a, c2.b], ['W', 1500 + half, 1500 + half + 900]); // 경첩 250, 옆벽이 가까워 90도에서 멈춤
  f.openings[0].style = '미닫이문'; F = derive(p).floors[0]; w = F.walls.find(v => v.openings.length); assert.deepEqual(leafCover(F, w, w.openings[0]), []); }
// 주방 창을 조리대보다 낮추면 걸린다. 2층 욕실 아래 안방
{ const p = defaultProject(); assert.equal(autoClash(p, derive(p)).counter.st, 'ok'); p.house.floors[0].openings.find(o => o.id === 'w4').sill = 600; const a = autoClash(p, derive(p)).counter; assert.equal(a.st, 'warn'); assert.match(a.lines[0], /600mm/);
  two(p); const f2 = p.house.floors[1]; f2.rooms = [{ id: 'u', name: '위 욕실', type: 'bath', x: 0, y: 3600, w: 3900, h: 4200 }]; f2.openings = []; assert.deepEqual(autoClash(p, derive(p)).stack.lines, ['2층 위 욕실 아래가 1층 안방']); }
// 보일러 배기: 기본 집 다용도실 창(w7)을 치우면 북쪽 벽에서 다음으로 가까운 것까지 멀어진다
{ const p = defaultProject(), gap = () => +autoClash(p, derive(p)).flue.lines[0].match(/([\d,]+)mm/)[1].replace(',', ''), a = gap(); p.house.floors[0].openings = p.house.floors[0].openings.filter(o => o.id !== 'w7'); assert(gap() > a); }
for (const t of TEMPLATES) { const p = defaultProject(); p.house = structuredClone(t.house); const s = JSON.stringify(ids(p)); assert(!/undefined|NaN/.test(s), t.name); }
{ const p = defaultProject(); p.house.floors[0].rooms = []; p.house.floors[0].openings = []; assert.deepEqual(autoClash(p, derive(p)), {}); }
// 기록: 같은 단추 두 번이면 취소, 메모가 있으면 남는다
{ const e = init(), l = ids(defaultProject()); markClash(e, 'access', 'yes', 't'); assert.equal(clashLeft(l, e).length, l.length - 1); e.clash.access.memo = '글'; markClash(e, 'access', 'yes'); assert.deepEqual(e.clash.access, { ok: '', at: '', memo: '글' }); e.clash.access.memo = ''; markClash(e, 'access', 'na'); markClash(e, 'access', 'na'); assert.deepEqual(e.clash, {});
  const old = { stage: '', steps: {}, insp: {} }; assert.equal(clashLeft(l, old).length, l.length); assert.equal(isLate(l[0], old, false), false); assert.equal(isLate(l[0], old, true, new Date(2100, 0, 1)), true); assert.equal(clashRows(l, old).length, l.length + 1); }
console.log('부딪힘 통과', CLASHES.length, '항목');
