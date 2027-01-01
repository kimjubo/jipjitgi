// 집 한 채 말고 여러 집·가게가 든 건물 견본. 견본마다 house.use 가 건물 종류(js/data/uses.js)다.
// 북쪽(y=0)이 길이다. 가게와 공용 현관은 길 쪽, 거실은 남쪽. 공용 계단은 꺾인 계단이라 방 폭 2.8~3.0m 를 잡아 한쪽 폭 1.2m 를 남긴다.
// 주방은 한 줄에 냉장고·개수대·인덕션이 들어가게 폭 3.3m 이상으로 잡는다.
// 세로 계단은 남쪽 끝에서 오르내리므로 계단 남쪽에 공용 복도(core)를 붙인다. 집마다 현관문(front)이 공용 복도로 난다.
import { floor, house } from './build.js';

const FACE = { E: 'W', W: 'E' }, END = { s: 'e', e: 's' };
/** 위아래로 맞닿은 두 방인가(사이 벽이 가로) */
const stacked = (a, b) => Math.abs(a[4] + a[6] - b[4]) < 1 || Math.abs(b[4] + b[6] - a[4]) < 1;
/** 집 하나의 방·문창에 이름표를 붙인다. W 를 주면 폭 W 인 건물에서 좌우로 뒤집는다. 집 밖 방(공용 복도 등)은 열쇠를 그대로 쓴다 */
function unit(tag, { rooms, items }, W) {
  const own = new Map(rooms.map(r => [r[0], r])), key = k => own.has(k) ? tag + k : k, flat = (a, b) => 'NS'.includes(b) || (own.has(b) && stacked(own.get(a), own.get(b)));
  return { rooms: rooms.map(([k, n, t, x, y, w, h]) => [tag + k, n, t, W ? W - x - w : x, y, w, h]),
    items: items.map(([kind, a, b, w, at, ...rest]) => [kind, key(a), W && FACE[b] || key(b), w, W && flat(a, b) ? END[at] || at : at, ...rest]) };
}
/** 공용부와 집들을 한 층으로 묶는다 */
const level = (n, opt, ...parts) => floor(n, parts.flatMap(p => p.rooms), parts.flatMap(p => p.items), opt);
/** 기본 땅(22×20m)에 놓는 자리. 좌우는 가운데, 뒤로 2.5m 만 남겨 길 쪽 앞마당에 차를 세운다 */
const mid = (w, d) => ({ x: Math.round((22000 - w) / 200) * 100, y: 17500 - d });
const SHOP1 = { height: 4000, ceiling: 3000 }, UP = { height: 2900, ceiling: 2400 };
const rc = (use, w, d, thick, finishes) => ({ use, system: '철근콘크리트', pos: mid(w, d), roof: { type: '평지붕' }, foundation: { height: 200, thick }, finishes: { ext: '치장벽돌', extColor: '#b9ab98', ...finishes } });

/* ---------- 집 조각 ---------- */
/** 방 둘 집. 북쪽 5.3×6m 에 침실 둘·욕실·현관, 남쪽에 거실·주방. R=남쪽 줄의 오른쪽 끝 */
const two = (R, core) => ({ rooms: [
  ['bed1', '침실 1', 'bed', 0, 0, 2700, 3200], ['bed2', '침실 2', 'bed', 2700, 0, 2600, 3200], ['bath', '욕실', 'bath', 0, 3200, 1600, 2800], ['hall', '복도', 'hall', 1600, 3200, 3700, 1200], ['pass', '안 복도', 'hall', 1600, 4400, 1300, 1600], ['entry', '현관', 'entry', 2900, 4400, 2400, 1600],
  ['liv', '거실', 'living', 0, 6000, 4100, 4000], ['kit', '주방·식당', 'kitchen', 4100, 6000, R - 4100, 2300], ['util', '다용도실', 'utility', 4100, 8300, R - 4100, 1700]
], items: [
  ['front', 'entry', core, 900], ['mid', 'entry', 'pass', 900], ['open', 'pass', 'hall', 1000], ['open', 'pass', 'liv', 1000], ['hinge', 'bed1', 'hall', 900], ['hinge', 'bed2', 'hall', 900], ['slide', 'bath', 'hall', 800, 's'], ['open', 'liv', 'kit', 1900], ['slide', 'util', 'kit', 800],
  ['high', 'bed1', 'N', 1500], ['high', 'bed2', 'N', 1500], ['bath', 'bath', 'W', 600], ['high', 'liv', 'S', 2700], ['tilt', 'liv', 'W', 900], ['tilt', 'util', 'S', 900]
] });
/** 방 셋 집. 북쪽 7.2m 폭에 침실 둘·주방·욕실·현관, 남쪽에 안방·거실. Y=남쪽 줄이 시작하는 곳 */
const three = (R, Y, core) => { const k = Y - 2300, b = Y - 2950; return { rooms: [
  ['bed2', '침실 2', 'bed', 0, 0, 2850, b], ['bed3', '침실 3', 'bed', 0, b, 2850, 2950], ['util', '다용도실', 'utility', 2850, 0, 1350, 1900], ['hall', '복도', 'hall', 2850, 1900, 1350, Y - 1900],
  ['kit', '주방·식당', 'kitchen', 4200, 0, 3300, k], ['bath', '욕실', 'bath', 4200, k, 1600, 2300], ['entry', '현관', 'entry', 5800, k, 1700, 2300], ['mas', '안방', 'master', 0, Y, 3300, 4000], ['liv', '거실', 'living', 3300, Y, R - 3300, 4000]
], items: [
  ['front', 'entry', core, 900], ['mid', 'entry', 'liv', 900], ['open', 'hall', 'liv', 900], ['open', 'hall', 'kit', 1200, 'e'], ['hinge', 'bed2', 'hall', 900], ['hinge', 'bed3', 'hall', 900], ['slide', 'bath', 'hall', 800], ['slide', 'util', 'kit', 800, 'e'], ['hinge', 'mas', 'liv', 900, 's'],
  ['high', 'bed2', 'N', 1500], ['high', 'bed3', 'W', 1200], ['tilt', 'util', 'N', 600], ['cook', 'kit', 'N', 1500, 1750], ['high', 'mas', 'S', 1800], ['high', 'liv', 'S', 3000]
] }; };

/* ---------- 땅콩집 ---------- */
const nut1 = { rooms: [
  ['util', '다용도실', 'utility', 0, 0, 1700, 3900], ['bath', '욕실', 'bath', 1700, 0, 1900, 2700], ['entry', '현관', 'entry', 3600, 0, 2200, 2700], ['hall', '복도', 'hall', 1700, 2700, 4100, 1200],
  ['kit', '주방·식당', 'kitchen', 0, 3900, 3700, 3600], ['st', '계단', 'stairs', 3700, 3900, 2100, 3600], ['liv', '거실', 'living', 0, 7500, 5800, 3200]
], items: [
  ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 900], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'kit', 1200], ['open', 'kit', 'liv', 2700], ['open', 'st', 'liv', 900, 's'], ['slide', 'util', 'kit', 800],
  ['big', 'liv', 'S', 2700], ['tilt', 'liv', 'W', 900], ['cook', 'kit', 'W', 1500], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'N', 600]
] };
const nut2 = { rooms: [
  ['bed3', '침실 3', 'bed', 0, 0, 2600, 3900], ['bed2', '침실 2', 'bed', 2600, 0, 3200, 2700], ['hall', '복도', 'hall', 2600, 2700, 1100, 4800], ['sto', '창고', 'storage', 3700, 2700, 2100, 1200],
  ['bath', '욕실', 'bath', 0, 3900, 2600, 2000], ['dress', '드레스룸', 'dress', 0, 5900, 2600, 1600], ['st', '계단', 'stairs', 3700, 3900, 2100, 3600], ['mas', '안방', 'master', 0, 7500, 5800, 3200]
], items: [
  ['open', 'st', 'hall', 900, 'e'], ['hinge', 'bed3', 'hall', 900], ['hinge', 'bed2', 'hall', 900], ['slide', 'sto', 'hall', 800], ['slide', 'bath', 'hall', 800], ['hinge', 'mas', 'hall', 900], ['slide', 'dress', 'mas', 800],
  ['high', 'bed3', 'N', 1200], ['tilt', 'bed3', 'W', 600], ['high', 'bed2', 'N', 1500], ['bath', 'bath', 'W', 600], ['high', 'mas', 'S', 2400], ['tilt', 'mas', 'W', 600]
] };

/* ---------- 다가구 ---------- */
const studio = { rooms: [
  ['kit', '주방', 'kitchen', 0, 0, 3800, 2200], ['room', '방·거실', 'living', 0, 2200, 3800, 3200], ['util', '보일러실', 'utility', 3800, 0, 1600, 1500], ['bath', '욕실', 'bath', 3800, 1500, 1600, 2300], ['entry', '현관', 'entry', 3800, 3800, 1600, 1600]
], items: [
  ['front', 'entry', 'core', 900], ['mid', 'entry', 'room', 900], ['slide', 'bath', 'room', 800], ['slide', 'util', 'kit', 800], ['open', 'kit', 'room', 2400],
  ['high', 'room', 'W', 1800], ['cook', 'kit', 'N', 1500], ['bath', 'util', 'N', 600]
] };
const pair = { rooms: [
  ['util', '다용도실', 'utility', 0, 5400, 1300, 2400], ['kit', '주방', 'kitchen', 1300, 5400, 3400, 2400], ['bath', '욕실', 'bath', 4700, 5400, 1500, 2400], ['entry', '현관', 'entry', 6200, 5400, 1400, 2400], ['bed', '침실', 'bed', 0, 7800, 2900, 3200], ['liv', '거실', 'living', 2900, 7800, 4700, 3200]
], items: [
  ['front', 'entry', 'core', 900], ['mid', 'entry', 'liv', 900], ['slide', 'bath', 'liv', 800], ['slide', 'util', 'kit', 800, 'e'], ['open', 'kit', 'liv', 1500], ['hinge', 'bed', 'liv', 900],
  ['high', 'liv', 'S', 2400], ['high', 'bed', 'S', 1500], ['bath', 'util', 'W', 600]
] };
const multiCore = n => ({ rooms: [['st', '공용 계단', 'stairs', 5400, 0, 2800, 4000], ['in', n > 1 ? '공용 복도' : '공용 현관', 'core', 8200, 0, 1600, 4000], ['core', '공용 복도', 'core', 5400, 4000, 4400, 1400]],
  items: [['open', 'st', 'core', 2400], ['open', 'core', 'in', 1200], ...(n > 1 ? [['tilt', 'in', 'N', 800], ['tilt', 'st', 'N', 900]] : [['front', 'in', 'N', 1000], ['tilt', 'st', 'N', 900, undefined, 700, 1700]])] });
const multi = n => level(n, n > 1 ? UP : { height: 3000, ceiling: 2400 }, multiCore(n), unit('a', pair), unit('b', pair, 15200), ...(n > 1 ? [unit('c', studio), unit('d', studio, 15200)] : []));

/* ---------- 빌라 ---------- */
const villaCore = n => ({ rooms: [['st', '공용 계단', 'stairs', 7500, 0, 2900, 4300], ['core', n > 1 ? '공용 복도' : '공용 현관', 'core', 7500, 4300, 2900, 1700], ...(n > 1 ? [] : [['box', '택배·청소 창고', 'storage', 7500, 6000, 2900, 2000]])],
  items: [['open', 'st', 'core', 2500], ...(n > 1 ? [['tilt', 'st', 'N', 900]] : [['front', 'core', 'W', 1000], ['slide', 'box', 'core', 900], ['tilt', 'st', 'N', 900, undefined, 700, 1700], ['fix', 'core', 'E', 900, undefined, 1200, 900]])] });
const villa = n => level(n, n > 1 ? UP : { height: 3000, ceiling: 2500 }, villaCore(n), ...(n > 1 ? [unit('a', three(8950, 6000, 'core')), unit('b', three(8950, 6000, 'core'), 17900)] : []));

/* ---------- 상가주택 3층 ---------- */
const sideCore = n => ({ rooms: [['st', '공용 계단', 'stairs', 6200, 0, 2800, 4500], ['core', n > 1 ? '공용 복도' : '공용 현관', 'core', 6200, 4500, 2800, 1500]],
  items: [['open', 'st', 'core', 2400], ...(n > 1 ? [['tilt', 'core', 'E', 800], ['tilt', 'st', 'N', 900]] : [['front', 'core', 'E', 1000], ['fix', 'st', 'N', 1200, undefined, 900, 2000]])] });
const store1 = { rooms: [['shop', '가게', 'shop', 0, 0, 6200, 10000], ['wc', '가게 화장실', 'bath', 6200, 6000, 2800, 1700], ['sto', '가게 창고', 'storage', 6200, 7700, 2800, 2300]],
  items: [['glass', 'shop', 'N', 1800, 1400], ['show', 'shop', 'N', 2700, 4300], ['show', 'shop', 'W', 2400, 1700], ['tilt', 'shop', 'W', 1200, 6500], ['tilt', 'shop', 'S', 1800], ['slide', 'wc', 'shop', 800], ['hinge', 'sto', 'shop', 900], ['bath', 'wc', 'E', 600], ['tilt', 'sto', 'S', 900]] };
const rentN = { rooms: [['kit', '주방', 'kitchen', 0, 0, 4600, 2200], ['room', '방·거실', 'living', 0, 2200, 4600, 3800], ['util', '보일러실', 'utility', 4600, 0, 1600, 2100], ['bath', '욕실', 'bath', 4600, 2100, 1600, 2300], ['entry', '현관', 'entry', 4600, 4400, 1600, 1600]],
  items: [['front', 'entry', 'core', 900], ['mid', 'entry', 'room', 900], ['slide', 'bath', 'room', 800], ['slide', 'util', 'kit', 800], ['open', 'kit', 'room', 3000], ['high', 'room', 'W', 2400], ['cook', 'kit', 'N', 1800], ['bath', 'util', 'N', 600]] };
const rentS = { rooms: [['room', '방·거실', 'living', 0, 6000, 4200, 4000], ['bath', '욕실', 'bath', 4200, 6000, 2300, 1900], ['entry', '현관', 'entry', 6500, 6000, 2500, 1900], ['kit', '주방', 'kitchen', 4200, 7900, 3400, 2100], ['util', '보일러실', 'utility', 7600, 7900, 1400, 2100]],
  items: [['front', 'entry', 'core', 900], ['mid', 'entry', 'kit', 900], ['slide', 'bath', 'room', 800], ['open', 'kit', 'room', 1000, 's'], ['slide', 'util', 'kit', 800, 's'], ['high', 'room', 'S', 2400], ['tilt', 'room', 'W', 900], ['cook', 'kit', 'S', 1500, 1550], ['bath', 'util', 'E', 600]] };
const ownerS = { rooms: [
  ['bed2', '침실 2', 'bed', 0, 0, 2900, 3400], ['util', '다용도실', 'utility', 0, 3400, 2900, 1300], ['sto', '창고', 'storage', 0, 4700, 2900, 1300], ['kit', '주방', 'kitchen', 2900, 0, 3300, 2300], ['hall', '안 복도', 'hall', 2900, 2300, 1200, 3700],
  ['bath', '욕실', 'bath', 4100, 2300, 2100, 2300], ['entry', '현관', 'entry', 4100, 4600, 2100, 1400], ['liv', '거실·식당', 'living', 0, 6000, 5600, 4000], ['mas', '안방', 'master', 5600, 6000, 3400, 4000]
], items: [
  ['front', 'entry', 'core', 900], ['mid', 'entry', 'hall', 900], ['open', 'hall', 'liv', 900], ['open', 'hall', 'kit', 900], ['hinge', 'bed2', 'hall', 900], ['slide', 'sto', 'hall', 800], ['slide', 'bath', 'hall', 800], ['slide', 'util', 'hall', 800], ['hinge', 'mas', 'liv', 900, 's'],
  ['high', 'bed2', 'N', 1500], ['tilt', 'util', 'W', 600], ['cook', 'kit', 'N', 1500, 1550], ['high', 'liv', 'S', 3000], ['tilt', 'liv', 'W', 900], ['high', 'mas', 'S', 1800]
] };

/* ---------- 상가주택 4층 ---------- */
const midCore = n => ({ rooms: [['st', '공용 계단', 'stairs', 5300, 0, 2800, 4500], ['in', n > 1 ? '공용 복도' : '공용 현관', 'core', 8100, 0, 1600, 6000], ['core', '공용 복도', 'core', 5300, 4500, 2800, 1500]],
  items: [['open', 'st', 'core', 2400], ['open', 'core', 'in', 1200], ...(n > 1 ? [['tilt', 'in', 'N', 800], ['tilt', 'st', 'N', 900]] : [['front', 'in', 'N', 1000], ['fix', 'st', 'N', 1200, undefined, 900, 2000]])] });
const bay = (D, X) => ({ rooms: [['shop', '가게', 'shop', 0, 0, 5300, D], ['wc', '가게 화장실', 'bath', 5300, 6000, X, 2300], ['sto', '가게 창고', 'storage', 5300, 8300, X, D - 8300]],
  items: [['glass', 'shop', 'N', 1800, 's'], ['show', 'shop', 'N', 2400, 'e'], ['show', 'shop', 'W', 2400, 's'], ['tilt', 'shop', 'S', 1800], ['slide', 'wc', 'shop', 800], ['hinge', 'sto', 'shop', 900], ['tilt', 'sto', 'S', 900]] });
const ownerL = (() => { const a = two(7500, 'core'), keep = ['bed1', 'bed2', 'bath', 'hall', 'pass', 'entry'], own = new Set(keep); return { rooms: [...a.rooms.filter(r => own.has(r[0])),
  ['liv', '거실', 'living', 0, 6000, 5000, 4000], ['kit', '주방·식당', 'kitchen', 5000, 6000, 3700, 4000], ['hall2', '복도 2', 'hall', 8700, 6000, 2700, 1300], ['util', '다용도실', 'utility', 8700, 7300, 2700, 2700], ['mas', '안방', 'master', 11400, 6000, 3600, 4000],
  ['hall3', '복도 3', 'hall', 9700, 3200, 1700, 2800], ['study', '서재·가족실', 'study', 9700, 0, 5300, 3200], ['dress', '드레스룸', 'dress', 11400, 3200, 2000, 2800], ['bath2', '안방 욕실', 'bath', 13400, 3200, 1600, 2800]],
  items: [...a.items.filter(i => own.has(i[1]) && !['liv', 'kit', 'util'].includes(i[2])), ['open', 'pass', 'liv', 1000], ['open', 'liv', 'kit', 3000], ['open', 'kit', 'hall2', 1000], ['slide', 'util', 'kit', 800], ['hinge', 'mas', 'hall2', 900], ['open', 'hall2', 'hall3', 1200], ['hinge', 'study', 'hall3', 900], ['slide', 'dress', 'mas', 800], ['slide', 'bath2', 'mas', 800],
    ['high', 'liv', 'S', 3000], ['tilt', 'liv', 'W', 900], ['high', 'kit', 'S', 2100], ['tilt', 'util', 'S', 900], ['high', 'mas', 'S', 2100], ['high', 'study', 'N', 2400], ['tilt', 'study', 'E', 900], ['bath', 'bath2', 'E', 600]] }; })();

/* ---------- 상가 딸린 빌라 5층 ---------- */
const liftCore = n => ({ rooms: [['st', '공용 계단', 'stairs', 7500, 0, 2800, 4500], ['lift', '엘리베이터', 'lift', 10300, 0, 1900, 1900], ['core', '공용 복도', 'core', 7500, 4500, 2800, 1500], ['in', n > 1 ? '승강기 홀' : '공용 현관', 'core', 10300, 1900, 1900, 4100]],
  items: [['open', 'st', 'core', 2400], ['open', 'core', 'in', 1200], ['slide', 'lift', 'in', 900], ...(n > 1 ? [['tilt', 'st', 'N', 900]] : [['front', 'in', 'E', 1000], ['fix', 'st', 'N', 1200, undefined, 900, 2000]])] });
const twin = { rooms: [['a', '가게 왼쪽', 'shop', 0, 0, 3750, 7600], ['b', '가게 오른쪽', 'shop', 3750, 0, 3750, 7600], ['wa', '가게 화장실', 'bath', 0, 7600, 2200, 2400], ['sa', '가게 창고', 'storage', 2200, 7600, 1550, 2400], ['sb', '가게 창고', 'storage', 3750, 7600, 1550, 2400], ['wb', '가게 화장실', 'bath', 5300, 7600, 2200, 2400]],
  items: [['glass', 'a', 'N', 1200, 's'], ['show', 'a', 'N', 1500, 'e'], ['glass', 'b', 'N', 1200, 's'], ['show', 'b', 'N', 1500, 'e'], ['show', 'a', 'W', 2400, 's'], ['tilt', 'a', 'W', 1200, 5500], ['tilt', 'b', 'E', 1200, 'e'], ['slide', 'wa', 'a', 800], ['slide', 'sa', 'a', 800], ['slide', 'wb', 'b', 800], ['slide', 'sb', 'b', 800], ['bath', 'wa', 'S', 600], ['bath', 'wb', 'S', 600]] };
const shopvilla = n => n === 1 ? level(1, SHOP1, liftCore(1), twin) : level(n, UP, liftCore(n), unit('a', three(9300, 6000, 'core')), unit('b', two(8200, 'in'), 17500));

/* ---------- 가게·사무실만 ---------- */
const cafe = n => floor(n, [['shop', n > 1 ? '2층 자리' : '카페', 'shop', 0, 0, 6200, 10200], ['kit', '주방', 'kitchen', 6200, 0, 3000, 2500], ['st', '계단', 'stairs', 6200, 2500, 3000, 4500], ['hall', '계단 앞', 'hall', 6200, 7000, 3000, 1500], ['wc', '화장실', 'bath', 6200, 8500, 3000, 1700]].map(r => n > 1 && r[0] === 'kit' ? ['kit', '창고', 'storage', ...r.slice(3)] : r), [
  ...(n > 1 ? [['show', 'shop', 'N', 5000, undefined, 1700, 900], ['high', 'shop', 'W', 2400, 2200], ['hinge', 'kit', 'shop', 900]] : [['glass', 'shop', 'N', 1800, 's'], ['show', 'shop', 'N', 3300, 'e'], ['show', 'shop', 'W', 3000, 2200], ['open', 'kit', 'shop', 1800], ['hinge', 'kit', 'E', 900, 's']]),
  ['open', 'hall', 'shop', 1200], ['open', 'st', 'hall', 2400], ['slide', 'wc', 'hall', 800], ['high', 'shop', 'W', 1800, 7000], ['high', 'shop', 'S', 2400], n > 1 ? ['tilt', 'kit', 'N', 900] : ['cook', 'kit', 'N', 1500], ['tilt', 'st', 'E', 900], ['bath', 'wc', 'E', 600]
], n > 1 ? { height: 3500, ceiling: 2800 } : SHOP1);
const office = n => floor(n, [['main', n > 1 ? '사무실' : '가게', n > 1 ? 'office' : 'shop', 0, 0, 6200, 10000], ['st', '공용 계단', 'stairs', 6200, 0, 2800, 4500], ['in', n > 1 ? '공용 복도' : '공용 현관', 'core', 9000, 1900, 1900, 4100], ['lift', '엘리베이터', 'lift', 9000, 0, 1900, 1900], ['hall', '공용 복도', 'core', 6200, 4500, 2800, 1500],
  ['wm', '남자 화장실', 'bath', 6200, 6000, 1600, 2300], ['wf', '여자 화장실', 'bath', 7800, 6000, 3100, 2300], ['sto', n > 1 ? '탕비실·창고' : '가게 창고', 'storage', 6200, 8300, 4700, 1700]], [
  ['open', 'st', 'hall', 2400], ['open', 'hall', 'in', 1200], ['slide', 'lift', 'in', 900], ['slide', 'wm', 'hall', 800], ['slide', 'wf', 'hall', 800, 's'], ['hinge', 'sto', 'main', 900],
  ['glass', 'main', 'hall', 1000], ...(n > 1 ? [['high', 'main', 'N', 4200], ['tilt', 'in', 'E', 900], ['tilt', 'st', 'N', 900]] : [['glass', 'main', 'N', 1800, 's'], ['show', 'main', 'N', 3000, 'e'], ['front', 'in', 'E', 1000], ['fix', 'st', 'N', 1200, undefined, 900, 2000]]),
  n > 1 ? ['high', 'main', 'W', 2700, 2200] : ['show', 'main', 'W', 2700, 2200], ['high', 'main', 'W', 2700, 7000], ['high', 'main', 'S', 2700], ['bath', 'wf', 'E', 600], ['tilt', 'sto', 'S', 1200]
], n > 1 ? { height: 3400, ceiling: 2700 } : SHOP1);
const OFF = { heating: '전기 냉난방기', floor: '포세린타일', wall: '친환경 페인트' };

export const BUILDINGS = [
  { id: 'nut2', name: '땅콩집 두 집', tags: ['2층', '두 집', '방 3+3', '목구조'], innerShear: true,
    desc: '벽 하나를 맞댄 쌍둥이 집이야. 집마다 현관, 계단, 방 셋, 욕실 둘이 따로 있어. 부모님이나 형제와 나눠 살거나 한쪽을 세놓기 좋아. 두 집 사이 벽은 불과 소리를 막는 벽으로 지어야 해. 안벽 몇 곳에도 합판을 대야 옆으로 버텨.',
    house: house([level(1, {}, unit('a', nut1), unit('b', nut1, 11600)), level(2, {}, unit('a', nut2), unit('b', nut2, 11600))], { use: 'duplex', pos: mid(11600, 10700), roof: { pitch: .35, overhang: 400 } }) },
  { id: 'multi10', name: '다가구 3층 열 집', tags: ['3층', '원룸', '투룸', '필로티 주차'],
    desc: '1층은 투룸 둘과 차 넉 대 자리, 2~3층은 층마다 원룸 둘과 투룸 둘이야. 계단과 복도는 같이 쓰고 주인 한 명이 통째로 가져. 투룸은 모두 남쪽 거실이야.',
    house: house([1, 2, 3].map(multi), rc('multi', 15200, 11000, 500)) },
  { id: 'villa6', name: '빌라 4층 여섯 집', tags: ['4층', '방 3', '필로티 주차'],
    desc: '1층은 기둥으로 띄워 차를 대고, 위 세 층에 층마다 두 집씩 있어. 집마다 방 셋에 남쪽 거실. 한 채씩 따로 팔 수 있어.',
    house: house([1, 2, 3, 4].map(villa), rc('villa', 17900, 10000, 600, { extColor: '#a4583f' })) },
  { id: 'shophouse3', name: '상가주택 3층', tags: ['3층', '가게 1칸', '세놓는 집 2', '주인집'],
    desc: '1층은 길가 가게, 2층은 세놓는 원룸 두 집, 3층은 방 둘에 거실이 넓은 주인집이야. 집에 가는 현관은 가게와 따로 동쪽에 있어.',
    house: house([level(1, SHOP1, sideCore(1), store1), level(2, UP, sideCore(2), unit('a', rentN), unit('b', rentS)), level(3, UP, sideCore(3), unit('a', ownerS))], rc('shophouse', 9000, 10000, 500)) },
  { id: 'shophouse4', name: '상가주택 4층', tags: ['4층', '가게 2칸', '세놓는 집 4', '주인집'],
    desc: '1층은 가게 두 칸, 2~3층은 투룸 네 집, 4층은 한 층을 다 쓰는 주인집이야. 공용 현관은 두 가게 사이에 있어. 길 쪽 앞마당에 여섯 대를 세우려면 땅이 300㎡(90평)쯤 필요해.',
    house: house([level(1, SHOP1, midCore(1), unit('a', bay(10000, 2200)), unit('b', bay(10000, 2200), 15000)), ...[2, 3].map(n => level(n, UP, midCore(n), unit('a', two(7500, 'core')), unit('b', two(7500, 'in'), 15000))), level(4, UP, midCore(4), unit('a', ownerL))], rc('shophouse', 15000, 10000, 600, { extColor: '#a4583f' })) },
  { id: 'shopvilla5', name: '상가 딸린 빌라 5층', tags: ['5층', '가게 2칸', '여덟 집', '엘리베이터', '필로티 주차'],
    desc: '1층은 가게 두 칸과 기둥 밑 주차, 2~5층은 층마다 방 셋 집과 방 둘 집이 하나씩이야. 엘리베이터가 있고 가게와 집을 하나씩 팔 수 있어. 앞마당까지 여덟 대를 세우려면 땅이 380㎡(115평)쯤 필요해.',
    house: house([1, 2, 3, 4, 5].map(shopvilla), rc('shopvilla', 17500, 10000, 700)) },
  { id: 'cafe2', name: '카페 건물 2층', tags: ['2층', '가게 1칸', '카페'],
    desc: '1층에서 주문하고 2층에서도 앉는 카페야. 길 쪽은 통유리, 화장실은 층마다 있어. 집은 없어.',
    house: house([1, 2].map(cafe), rc('shop', 9200, 10200, 400, { ...OFF, ext: '스타코', extColor: '#eeebe3' })) },
  { id: 'office4', name: '상가·사무실 4층', tags: ['4층', '가게 1칸', '사무실 3', '엘리베이터'],
    desc: '1층은 가게, 2~4층은 층마다 사무실 하나야. 층마다 남녀 화장실이 따로 있고 엘리베이터로 오르내려.',
    house: house([1, 2, 3, 4].map(office), rc('shop', 10900, 10000, 600, { ...OFF, ext: '세라믹사이딩', extColor: '#b9b2a6' })) }
];
