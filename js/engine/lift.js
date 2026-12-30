// 엘리베이터 기준값과 승강로 계산. 화면·도면·3D·물량이 모두 여기 값을 쓴다. 순수 함수(DOM 없음), 단위 mm.
// 치수는 국내 주택용 제품 자료(3인승 200kg, 카 안쪽 920×1050, 피트 1000, 맨 위층 바닥에서 3600)에서 넉넉한 쪽을 골랐다. 제품마다 달라서 업체 도면으로 확정한다.
export const LIFT = { size: 1900, inner: 1500, pit: 1000, over: 3600, slab: 200, door: 800, doorH: 2000, people: 3, kg: 200, car: { w: 920, d: 1050, h: 2100 }, travel: 12000, kw: 3, breaker: 30, front: 1200, tax: 200 };
export const LIFT_NOTE = '엘리베이터 치수는 국내 주택용 3인승 제품 자료에서 넉넉하게 잡은 값이야. 승강로 안쪽 크기·피트 깊이·꼭대기 높이는 제품마다 달라. 업체 승강로 도면을 받아 확정한 다음 기초를 파.';
const same = (a, b) => Math.abs(a.x - b.x) < 60 && Math.abs(a.y - b.y) < 60 && Math.abs(a.x + a.w - b.x - b.w) < 60 && Math.abs(a.y + a.h - b.y - b.h) < 60;
export const isLift = r => r?.type === 'lift';
export const hasLift = p => p.house.floors.some(f => f.rooms.some(isLift));
/** 방에서 둘레 벽 두께 절반씩 뺀 안쪽 */
function inner(r, f) {
  const t = (dir, at) => Math.max(0, ...f.walls.filter(w => w.dir === dir && Math.abs(w.at - at) < 1 && w.rooms.includes(r.id)).map(w => w.thick)) / 2, x = r.x + t('v', r.x), y = r.y + t('h', r.y);
  return { x, y, w: r.x + r.w - t('v', r.x + r.w) - x, h: r.y + r.h - t('h', r.y + r.h) - y };
}
/** 승강장 문: 이 층 승강로에 달린 문들 [{o, w, side, to}] */
export function liftDoors(f, r) {
  return f.walls.filter(w => w.rooms.includes(r.id)).flatMap(w => w.openings.filter(o => o.kind !== 'window').map(o => ({ o, w, side: w.dir === 'h' ? (Math.abs(w.at - r.y) < 60 ? 'N' : 'S') : Math.abs(w.at - r.x) < 60 ? 'W' : 'E', to: f.rooms.find(q => q.id !== r.id && w.rooms.includes(q.id)) || null })));
}
/**
 * 승강로 목록. 같은 자리에 겹친 층끼리 하나로 묶는다.
 * → [{x,y,w,h(중심선), I(전 층 안쪽 공통), stops:[{f, r, doors}], from, to, full, z0, z1, pit, travel, top, roofZ, out}]
 * top=꼭대기 천장 밑 높이, roofZ=그 자리 지붕 면 높이(없으면 최상층 위), out=지붕 위로 나오는 높이(천장판 포함)
 */
export function liftShafts(d) {
  const out = []; d.floors.forEach((f, i) => f.rooms.filter(isLift).forEach(r => { const s = out.find(s => s.to === i - 1 && same(s, r)); if (s) { s.to = i; s.stops.push({ f, r, doors: liftDoors(f, r) }); } else out.push({ x: r.x, y: r.y, w: r.w, h: r.h, from: i, to: i, stops: [{ f, r, doors: liftDoors(f, r) }] }); }));
  for (const s of out) {
    const q = s.stops.map(v => inner(v.r, v.f)), x = Math.max(...q.map(v => v.x)), y = Math.max(...q.map(v => v.y)), a = s.stops[0].f, b = s.stops.at(-1).f, c = [s.x + s.w / 2, s.y + s.h / 2];
    s.I = { x, y, w: Math.min(...q.map(v => v.x + v.w)) - x, h: Math.min(...q.map(v => v.y + v.h)) - y }; s.full = s.from === 0 && s.to === d.floors.length - 1; s.z0 = a.z0; s.pit = a.z0 - LIFT.pit; s.travel = b.z0 - a.z0; s.top = b.z0 + LIFT.over;
    const roof = d.roofs.find(v => v.level === b.index && v.zAt && v.cover?.some(k => c[0] > k.x && c[0] < k.x + k.w && c[1] > k.y && c[1] < k.y + k.h)), zs = roof && roof.type !== '평지붕' ? [[s.x, s.y], [s.x + s.w, s.y], [s.x, s.y + s.h], [s.x + s.w, s.y + s.h], c].map(p => roof.zAt(...p)).filter(Number.isFinite) : [];
    s.roofZ = zs.length ? Math.min(...zs) : b.z1; s.z1 = Math.max(s.top + LIFT.slab, b.z1); s.out = Math.max(0, s.z1 - s.roofZ); if (s.out < 50) s.out = 0;
    const side = s.stops.map(v => v.doors[0]?.side).filter(Boolean); s.side = side[0] || null; s.sides = [...new Set(s.stops.flatMap(v => v.doors.map(k => k.side)))]; s.volume = s.w * s.h * (s.z1 - s.pit) / 1e9;
  } return out;
}
/** 층이 둘 이상 이어진 첫 승강로(없으면 null) */
export const liftOf = d => liftShafts(d).filter(s => s.stops.length > 1).sort((a, b) => b.stops.length - a.stops.length)[0] || null;
/** 카가 놓이는 네모(집 좌표): 문 쪽에 붙인다 */
export function carBox(s) {
  const I = s.I, ns = !s.side || s.side === 'N' || s.side === 'S', cw = Math.min(LIFT.car.w + 60, (ns ? I.w : I.h) - 200), cd = Math.min(LIFT.car.d + 60, (ns ? I.h : I.w) - 200), gap = 90;
  const w = ns ? cw : cd, h = ns ? cd : cw; let x = I.x + (I.w - w) / 2, y = I.y + (I.h - h) / 2; if (s.side === 'N') y = I.y + gap; if (s.side === 'S') y = I.y + I.h - gap - h; if (s.side === 'W') x = I.x + gap; if (s.side === 'E') x = I.x + I.w - gap - w;
  return { x, y, w, h };
}
/** 윗층 바닥에 뚫리는 승강로 구멍. 아래층 같은 자리에 승강로가 있을 때만 */
export const liftHoles = (d, i) => !i || !d.floors[i]?.rooms.some(isLift) ? [] : liftShafts(d).filter(s => s.from < i && s.to >= i).map(s => s.I);
