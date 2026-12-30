// node test/site-capacity.mjs — 지을 수 있는 크기, 북쪽 사선, 깔아 둔 그림 축척. 기대값은 손계산
import assert from 'assert';
import { defaultProject, derive } from '../js/core/model.js'; import { sunNeed, houseInside, sunCheck } from '../js/engine/sitegeo.js';
import { capacity, pick, section, sunTop, reason } from '../js/site/capacity.js';
const near = (a, b, t, e = .02) => assert(Math.abs(a - b) <= e, `${t}: ${a} ≠ ${b}`);
const make = (zone, W, T, road, more = {}) => { const p = defaultProject(); Object.assign(p.site, { zone, poly: [[0, 0], [W, 0], [W, T], [0, T]], roads: road == null ? [] : [{ edge: road, width: 6000 }] }, more); return p; };
// 벽 두께 절반 = (18+19+1+50+11+140+19)/2 = 129mm. 1) 계획관리 22×20m, 북쪽 도로
let c = capacity(make('계획관리지역', 22000, 20000, 0));
near(c.half, 129, '벽 절반'); near(c.levels[0].area, (22 - 2 * .629) * (20 - .629 - .129), '놓을 자리'); near(c.floor1, 176, '1층 = 440×40%'); near(c.gross, 440, '연면적 = 440×100%');
assert.deepEqual([c.floors, c.legal, c.why1, c.why], [3, 4, 'bcr', 'far']); near(c.maxGross[0], 176, '1층만'); near(c.maxGross[1], 352, '2층');
let k = pick(c, 2, 200); near(k.floor1, 100, '2층 200㎡'); near(k.bcr, 100 / 440 * 100, '건폐율'); near(k.far, 200 / 440 * 100, '용적률'); assert.equal(k.cars, 2); near(pick(c, 1, 999).gross, 176, '한도 넘으면 한도로');
assert.equal(reason(c), '1층은 건폐율 40%가, 연면적은 용적률 100%가 막고 있어.');
// 2) 제2종일반 10×12m, 남쪽 도로. 높이 0.4+2.9n+0.6: 3층 9.7m → 1.5m, 4층 12.6m → 5m, 5층 15.5m → 5m
c = capacity(make('제2종일반주거지역', 10000, 12000, 2)); const w = 10 - 2 * .629;
[1.629, 1.629, 1.629, 5.129, 5.129].forEach((g, i) => near(c.levels[i].area, w * (12 - g - .129), `${i + 1}층 자리`));
near(c.floor1, 72, '120×60%'); near(c.maxGross[3], 72 * 3 + w * 6.742, '4층 합'); near(c.gross, 300, '120×250%'); assert.equal(c.floors, 5);
k = pick(c, 4, 1e9); near(k.plates[3], w * 6.742, '깎인 4층'); near(k.floor1, 72, '1층'); near(k.plates.reduce((a, b) => a + b), k.gross, '층 합');
let s = section(c, k, 20000); near(s.boxes[3].u1, -5000, '4층 북쪽 끝은 경계에서 5m', 1); assert(s.boxes[0].u1 > s.boxes[3].u1 && s.boxes[0].u1 <= -1499); assert(s.boxes.every(b => Math.abs(b.u0 - s.boxes[0].u0) < 1), '남쪽 면은 맞춤');
// 3) 북쪽이 6m 도로면 도로 건너편에서 재니까 1.5m·5m가 이미 채워진다
c = capacity(make('제2종일반주거지역', 10000, 12000, 0)); c.levels.forEach(l => near(l.area, w * (12 - .629 - .129), '북쪽 도로'));
// 4) 좁은 길 후퇴 3m 도로: 0.5m 물러나 20×20 → 390㎡
c = capacity(make('제1종일반주거지역', 20000, 20000, 2, { roads: [{ edge: 2, width: 3000 }] })); near(c.net, 390, '후퇴 뺀 땅'); near(c.floor1, 234, '390×60%'); assert.equal(c.top, 4); near(c.levels[0].area, (20 - 1.258) * (20 - 1.629 - .629), '후퇴한 자리');
// 5) 조례값, 전용주거 1m, 더 띄우기
c = capacity(make('계획관리지역', 22000, 20000, 0, { ordBcr: 30, ordFar: 80 })); near(c.floor1, 132, '조례 30%'); near(c.gross, 352, '조례 80%');
assert.equal(capacity(make('제1종전용주거지역', 20000, 20000, 0)).gap, 1000); near(capacity(make('계획관리지역', 22000, 20000, 0), { gap: 3000 }).levels[0].area, (22 - 6.258) * (20 - 3.129 - .129), '3m 띄움');
// 6) 돌려도 넓이 같음: 북쪽 90도 = 오른쪽(동쪽 변)이 북. 30도 돌린 땅은 북쪽도 같이
near(capacity(make('제2종일반주거지역', 12000, 10000, 3, { north: 90 })).levels[3].area, w * 6.742, '90도');
{ const p = make('제2종일반주거지역', 10000, 12000, 2), t = Math.PI / 6; p.site.poly = p.site.poly.map(([x, y]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]); p.site.north = 30; near(capacity(p).levels[3].area, w * 6.742, '30도'); }
// 7) ㄱ자 땅: 20×20에서 북동 10×10을 뺀 모양. 비도시라 일조 없음. 안쪽 모서리는 반지름 0.629 부채꼴
{ const p = make('계획관리지역', 1, 1); p.site.poly = [[0, 0], [10000, 0], [10000, 10000], [20000, 10000], [20000, 20000], [0, 20000]]; const g = .629, L = 20 - 2 * g, want = L * L - 10 * 10; const a = capacity(p).levels[0].area; near(a, want + (1 - Math.PI / 4) * g * g, 'ㄱ자', .05); }
// 8) 목이 좁은 땅은 큰 쪽 덩어리만: 10×10 두 개가 1m 목으로 이어짐
{ const p = make('계획관리지역', 1, 1); p.site.poly = [[0, 0], [10000, 0], [10000, 4500], [12000, 4500], [12000, 0], [24000, 0], [24000, 10000], [12000, 10000], [12000, 5500], [10000, 5500], [10000, 10000], [0, 10000]]; near(capacity(p).levels[0].area, (12 - 1.258) * (10 - 1.258) + .0746, '큰 덩어리(목 입구로 둥글게 나온 0.0746 포함)'); }
// 9) 너무 좁으면 0
{ const x = capacity(make('계획관리지역', 1000, 20000, 0)); near(x.gross, 0, '좁은 땅'); assert(/안 남아/.test(reason(x))); assert.equal(section(x, pick(x, 1, 10)), null); }
// 10) 사선 역함수가 rules와 맞는지, 판정 엔진도 같은 자리를 통과시키는지
for (let h = 100; h < 40000; h += 50) assert(sunTop(sunNeed(h)) >= h, 'sunTop ' + h); for (let x = 0; x < 20000; x += 50) { const t = sunTop(x); if (t) assert(sunNeed(t) <= x, 'sunNeed ' + x); }
{ const p = make('제2종일반주거지역', 22000, 20000, 2), d = derive(p); p.house.roof.overhang = 0; const e = derive(p); p.house.pos = { x: 629, y: 1629 }; assert(houseInside(p, e) && sunCheck(p, e).margin > -1); p.house.pos.y -= 20; assert(sunCheck(p, e).margin < 0); assert(d); }
console.log('지을 수 있는 크기 통과');
// 그림 깔기: 축척·가운데 유지·같이 돌기
import { IMG, scaleOf, place, toLand, turnWith, followTurn, corners } from '../js/site/underlay.js';
near(scaleOf([100, 100], [400, 500], 25), 50, '500px=25m → 50mm/px'); assert.equal(scaleOf([1, 1], [2, 1], 10), null); assert.equal(scaleOf([0, 0], [100, 0], 0), null);
let o = place({ ...IMG, w: 800, h: 600 }, { mm: 50 }, [11000, 10000]); assert.deepEqual([o.x, o.y], [11000 - 20000, 10000 - 15000]); assert.deepEqual(corners(o)[2], [31000, 25000]);
o = place(o, { rot: 90 }); toLand(o, [400, 300]).forEach((v, i) => near(v, [11000, 10000][i], '돌려도 가운데 그대로')); near(o.x, 11000 + 15000, '90도 왼쪽 위'); near(o.y, 10000 - 20000, '90도 왼쪽 위');
{ const a = place({ ...IMG, w: 800, h: 600 }, { mm: 50 }, [0, 0]), b = turnWith(a, 90, [1000, 0], 'A', 'B'), c0 = toLand(b, [400, 300]); near(c0[0], 1000, '땅과 같이 돎'); near(c0[1], -1000, '땅과 같이 돎'); assert.equal(followTurn(b, 'B'), null); const u = followTurn(b, 'A'); assert.deepEqual([u.x, u.y, u.rot], [a.x, a.y, 0]); assert.equal(followTurn(u, 'B').rot, 90); assert.equal(followTurn({ ...b, x: 5 }, 'A'), null); }
console.log('그림 깔기 통과');
