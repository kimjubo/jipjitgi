// node test/plan-make.mjs — 조건으로 평면 만들기, 참고 점수, 휠체어 점검, 밑그림 축척. 화면 없이.
import assert from 'assert';
import { defaultProject, derive, PYEONG } from '../js/core/model.js';
import { TEMPLATES } from '../js/data/templates.js';
import { readWish, koNum } from '../js/plan/wish.js';
import { makePlans } from '../js/plan/make.js';
import { stretchTo, grossOf } from '../js/plan/stretch.js';
import { scorePlan, roomCount } from '../js/plan/score.js';
import { checkWheel, freeCircle } from '../js/plan/wheel.js';
import { calibrate, firstPlace, traceBox } from '../js/plan/trace.js';
import { reviewPlan } from '../js/plan/advice.js';
import { checkRules } from '../js/engine/rules.js';
import { allSheets, sheetErrors } from '../js/drawings/index.js';
// 기본은 안 8개만 도면까지 그린다(1분 안). 전부: node test/plan-make.mjs -all [나머지/몫, 나눠 돌릴 때 0/3 처럼]
const ALL = process.argv.includes('-all'), PART = (process.argv[3] || '0/1').split('/').map(Number);
const P = () => defaultProject(), near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`), W = s => readWish(s).wish;

{ // 문장 읽기
  const r = readWish('32평 단층 방 3 욕실 2 남향 거실, 안방 드레스룸'); assert.deepEqual([r.wish.py, r.wish.floors, r.wish.rooms, r.wish.baths, r.wish.face, r.wish.dress], [32, 1, 3, 2, 'S', true]); assert.deepEqual(r.unknown, []);
  assert.deepEqual(['서른두', '삼십이', '스물', '15', '십', '세', '가나'].map(koNum), [32, 32, 20, 15, 10, 3, null]);
  const t = [['서른평 이층집 방셋 화장실 두 개', [30, 2, 3, 2]], ['방3개 욕실1개 25평 1층', [25, 1, 3, 1]], ['99㎡ 2층 방 네 개', [29.9, 2, 4, 0]], ['두 개의 욕실, 투룸', [0, 0, 2, 2]], ['12.5평 원룸', [12.5, 0, 1, 0]]]; for (const [s, v] of t) { const w = W(s); assert.deepEqual([w.py, w.floors, w.rooms, w.baths], v, s); }
  assert.equal(W('드레스룸 없이 방 2').dress, false); assert.equal(W('안방 큰 집').rooms, 0); assert.equal(W('동향 집').face, 'E'); assert.equal(W('휠체어 다니는 집').easy, true); assert.equal(W('기역자 집').shape, 'ㄱ자');
  assert.deepEqual(readWish('30평 수영장 있는 집, 지하실').unknown, ['수영장', '지하실']); assert.deepEqual(readWish('30평 40평').unknown, ['40평']); assert.deepEqual(readWish('').unknown, []); console.log('통과 문장 읽기');
}
{ // 늘리기: 넓이 목표 1% 안, 방·개구부 수 그대로, 계단은 위아래 같은 자리
  for (const t of TEMPLATES) for (const k of [.8, .9, 1.1, 1.25]) { const a = grossOf(t.house.floors) * k, r = stretchTo(t.house.floors, a); assert.ok(r.area > a * .985, t.id + k); if (k > 1) assert.ok(Math.abs(r.area - a) < a * .015, `${t.id} ${k} ${r.area / a}`); const p = P(); p.house.floors = r.floors; const d = derive(p); assert.deepEqual(d.warnings.filter(w => !/대지/.test(w.msg)), [], t.id + k); assert.equal(d.floors.flatMap(f => f.orphans).length, 0);
    const st = r.floors.map(f => f.rooms.find(q => q.type === 'stairs')).filter(Boolean); if (st.length > 1) assert.deepEqual(['x', 'y', 'w', 'h'].map(q => st[0][q]), ['x', 'y', 'w', 'h'].map(q => st[1][q])); }
  console.log('통과 늘리고 줄이기');
}
{ // 점수 손계산: 기본 집. 채광 = (거실3×1 + 안방2×1 + 침실1×1 + 주방1×.35)/7 = 6.35/7 → 18.14 → 18. 복도 4.68/98.28=4.8% → 20
  const p = P(), s = scorePlan(p, derive(p)), v = Object.fromEntries(s.parts.map(q => [q.id, q.score])); assert.equal(v.sun, 18); assert.equal(v.hall, 20);
  // 동선: 현관→복도→주방 2칸 10점, 물 쓰는 방 4개 중 동쪽 욕실만 떨어짐 6×3/4=4.5, 다용도실 4 → 18.5/20 → 반올림 19(18.5)
  assert.equal(v.flow, 19); // 사생활: 침실은 복도(1), 안방은 거실(.5) → 7.5, 손님 욕실 5, 복도로 난 문 5 → 17.5 → 18
  assert.equal(v.privacy, 18); assert.equal(s.total, s.parts.reduce((a, q) => a + q.score, 0));
  p.site.north = 180; assert.equal(scorePlan(p, derive(p)).parts[0].score, 12); // 뒤집힌 땅: 거실 북 3×.35 + 안방 옆창 동 2×.8 + 침실 옆창 서 .6 + 주방 남 1 = 4.25, /7×20 = 12.1
  const e = P(); e.house.floors[0].rooms = []; e.house.floors[0].openings = []; const z = scorePlan(e, derive(e)); assert.ok(z.parts.every(q => q.score === 0)); assert.equal(checkWheel(e, derive(e)).length, 5); console.log('통과 점수', s.total);
}
{ // 휠체어 손계산
  near(freeCircle({ x: 0, y: 0, w: 2000, h: 3000 }, [], 50), 2000); near(freeCircle({ x: 0, y: 0, w: 2000, h: 3000 }, [{ x: 0, y: 0, w: 2000, h: 1600 }], 50), 1400, 50);
  const p = P(), c = Object.fromEntries(checkWheel(p, derive(p)).map(i => [i.id, i])); assert.equal(c.door.status, 'fail'); assert.match(c.door.value, /최소 0.72m/); // 800-80
  assert.match(c.step.msg, /4.8m/); /* 0.4m×12 */ assert.equal(c.hall.status, 'warn'); assert.equal(c.hall.value, '1.07m'); /* 1200-127 */ assert.equal(c.turn.status, 'fail'); assert.equal(c.ground.status, 'ok');
  const n = c.door.fix.run(p); assert.ok(n > 0); const d = derive(p); assert.deepEqual(d.warnings, []); assert.ok(!reviewPlan(p, d).items.some(i => i.level === 'fail'));
  const q = P(), f = TEMPLATES.find(t => t.rule === 'barrierfree'); q.house = JSON.parse(JSON.stringify(f.house)); const r = Object.fromEntries(checkWheel(q, derive(q)).map(i => [i.id, i.status])); assert.deepEqual([r.door, r.hall, r.turn], ['ok', 'ok', 'ok']); console.log('통과 휠체어');
}
{ // 밑그림: 1000×500px, 두 점이 400px(=화면에서 5600mm) → 실제 6000mm 면 15mm/px, 첫 점은 제자리
  const t = { ...firstPlace(1000, 500, { x: 0, y: 0, w: 0, h: 0 }), k: 14 }, a = [t.cx - 400 * 14, t.cy], b = [t.cx, t.cy], v = calibrate(t, a, b, 6000); near(v.k, 15); near(v.cx - 400 * v.k, a[0]); near(v.cy, t.cy); const x = traceBox(v); near(x.w, 15000); near(x.h, 7500);
  assert.equal(calibrate(t, a, a, 6000), null); assert.equal(calibrate(t, a, b, 0), null); assert.equal(calibrate(t, a, b, NaN), null); console.log('통과 밑그림 축척');
}
{ // 25평 이하 2층집
  const go = w => makePlans(P(), { floors: 2, ...w }, TEMPLATES), py = v => v.area / PYEONG; let r = go({ py: 20, rooms: 2 }); assert.ok(r.plans.some(v => !v.miss.length), '20평 방 2'); r = go({ py: 25, rooms: 2, baths: 2 }); assert.ok(r.plans.some(v => !v.miss.length), '25평 방 2 욕실 2');
  r = go({ py: 25, rooms: 3, baths: 2 }); assert.ok(r.plans.some(v => py(v) < 27 && !v.miss.join().includes('개를')), '25평 방 3 욕실 2'); r = go({ py: 13 }); assert.ok(r.plans.length && r.plans.every(v => v.miss.some(m => /13평을 원했는데/.test(m))) && r.why.length, '너무 작은 2층'); console.log('통과 작은 2층집');
}
{ // 여러 조건: 만든 안이 전부 돌아가고, 못 맞춘 조건은 빠짐없이 적혀 있다
  const cases = []; for (const py of [0, 12, 15, 18, 22, 25, 28, 32, 36, 40, 45, 50]) for (const [rooms, baths] of [[0, 0], [1, 1], [2, 1], [3, 2], [4, 2]]) for (const floors of [1, 2]) cases.push({ py, rooms, baths, floors, face: ['', 'E', 'W', 'N'][(py + rooms) % 4], dress: (py + baths) % 2 === 0, study: rooms === 3 && py % 3 === 0, easy: py === 28 });
  for (const k of ['farmhut', 'shelter']) cases.push({ kind: k, py: k === 'farmhut' ? 6 : 10 }); cases.push({ py: 32, rooms: 9, baths: 7 }, { py: 200 }, { py: 3 }, { floors: 3 }, { py: 27, shape: 'ㄱ자' }, { py: 31, shape: 'ㄷ자', rooms: 3 });
  let made = 0, none = 0, drawn = 0; const seen = new Set(), start = Date.now(), bad = /NaN|undefined|Infinity/;
  for (const [i, w] of cases.entries()) {
    const base = P(); base.site.north = [0, 0, 90, 20, 180][i % 5]; base.site.poly = [[0, 0], [30000, 0], [30000, 30000], [0, 30000]]; if (i % 7 === 3) base.house.system = '철근콘크리트'; if (i % 7 === 5) base.house.system = '경량철골'; const raw = JSON.stringify(base), { plans, why } = makePlans(base, w, TEMPLATES), id = JSON.stringify(w); assert.equal(JSON.stringify(base), raw, '원본을 건드림'); assert.ok(plans.length <= 4);
    if (!plans.length) { none++; if (process.argv.includes('-v')) console.log(id, why); assert.ok(why.length && why.every(Boolean), id); continue; } if (plans.length < 4) assert.ok(why.length, id);
    for (const v of plans) { made++; const p = { ...base, house: v.house }, d = derive(p), n = roomCount(d), miss = v.miss.join(' '); assert.deepEqual(d.warnings.filter(q => !/대지/.test(q.msg)), [], id);
      if (w.rooms && n.rooms !== w.rooms) assert.match(miss, /방 \d+개를/, id); if (w.baths && n.baths !== w.baths) assert.match(miss, /욕실 \d+개를/, id); if (w.py && Math.abs(d.areas.gross / PYEONG - w.py) > w.py * .031) assert.match(miss, /평을 원했는데/, id); if (w.floors) assert.equal(d.floors.length, w.floors);
      assert.deepEqual(reviewPlan(p, d).items.filter(q => q.level !== 'tip').map(q => q.title), [], id); assert.ok(d.floors.every(f => f.rooms.every(r => [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 600 && r.h > 600)));
      const rules = checkRules(p, d); assert.ok(rules.length > 5); assert.ok(!bad.test(JSON.stringify(rules)), id); assert.ok(Number.isFinite(v.score.total) && v.score.total >= 0 && v.score.total <= 100); assert.ok(!bad.test(JSON.stringify([v.score, v.miss, v.changes, checkWheel(p, d)])), id);
      const key = JSON.stringify(v.house.floors); if (seen.has(key)) continue; seen.add(key); if (ALL ? seen.size % PART[1] === PART[0] : drawn < 8 && made % 40 === 1) { drawn++; const sh = allSheets(p, d); assert.deepEqual(sheetErrors(), [], id); assert.ok(sh.length > 25); for (const s of sh) assert.ok(!/NaN|undefined|Infinity/.test(s.svg), `${id} ${s.no}`); } } }
  console.log(`통과 조건 ${cases.length}개 → 안 ${made}개(도면까지 ${drawn}개), 못 만든 조건 ${none}개, ${((Date.now() - start) / 1000).toFixed(1)}초`); assert.ok(cases.length >= 100 && made > 200);
}
process.exit(0);
