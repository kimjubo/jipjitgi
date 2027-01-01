// 자재 물량표(BOQ). 순수 함수, DOM 없음.
// 흐름: measure(집 모델 → 실측값) → 공정별 모듈이 add()로 품목 등록 → 할증·주문단위 올림·금액 계산.
// waste 는 % (5 = 5%). amount = orderQty × price(자재, 부가세 별도). laborAmount = qty × labor(시공비, 할증 제외).
import { SYSTEMS, ROOM_TYPES, wallThickness } from '../core/model.js';
import { FLOOR_BUILDUP, groundItems, frameItems, roofItems } from './boq/shell.js';
import { roofGeom } from '../drawings/axon.js';
import { liftItems } from './boq/lift.js';
import { complexItems, splitMeasure } from './boq/complex.js';
import { envelopeItems, mepItems, interiorItems, outsideItems } from './boq/fit.js';

export const PRICE_AS_OF = '2026-12-30';
/** 단가 근거. checked:true 는 공개된 값을 검색으로 본 것, 나머지는 전부 추정 대표값(견적으로 바꿔야 함) */
export const PRICE_NOTES = [
  { name: '레미콘', text: '수도권 2026년 25-27-150 규격 99,600원/㎥(업계 자료, 언론 교차 확인 안 됨). 2025년 25-24-150은 91,400원. 소량 주택 현장은 할인이 적고 운반비가 붙어 더 비싸게 잡음.', url: 'https://www.sankun.com/blog/detail/1224_2026-remicon-price-per-cubic-meter-by-region', checked: true },
  { name: '구조목·OSB', text: '2026년 6월 판매처 게시가: 38×140 12자 14,100원, 38×89 12자 9,000원, OSB 11mm 4×8 13,000~14,200원.', url: 'https://m.cafe.daum.net/realtyacademy/1vqX/17666', checked: true },
  { name: '그 밖의 단가', text: '2026년 시세 범위에서 잡은 추정 대표값. 공식 고시가가 아님. 지역·물량·운반비로 크게 달라지니 견적 받은 값으로 고쳐 써.', checked: false },
  { name: '시공비', text: '품목 수량당 도급 시공비 추정 대표값. 시중노임단가(하루 품삯)가 아님. 목구조·경량철골 뼈대는 13일×4명×하루 30만원과 맞춰 봤고, 나머지는 견적으로 확인 필요.', checked: false }
];

const ORDER = ['prep', 'permit', 'site', 'foundation', 'frame', 'roof', 'window', 'mep', 'insul', 'exterior', 'interior', 'finish', 'civil', 'approval'];
const M = 1000, M2 = 1e6, sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
export const num = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('ko-KR', { maximumFractionDigits: d });

/** 물량 산출에 쓰는 실측값 묶음. 길이 m, 면적 ㎡ */
export function measure(project, d) {
  const H = project.house, sys = SYSTEMS[H.system] ? H.system : '목구조', F = H.foundation, f1 = d.floors[0];
  const tExt = wallThickness(sys, true, project.site.climate) / M, floors = d.floors.filter(f => f.rooms.length);
  const opens = floors.flatMap(f => f.walls.flatMap(w => w.openings.map(o => ({ ...o, ext: w.ext, floor: f.name, fi: f.index, rooms: w.rooms, area: o.w * o.h / M2 }))));
  // 방 안목 치수: 벽 중심선에서 양쪽 벽 두께 절반씩 뺀 실제 바닥
  const rooms = floors.flatMap(f => f.rooms.filter(r => !ROOM_TYPES[r.type]?.noArea).map(r => {
    const half = (dir, at) => Math.max(0, ...f.walls.filter(w => w.dir === dir && w.at === at && w.rooms.includes(r.id)).map(w => w.thick)) / 2;
    const nw = Math.max(0, r.w - half('v', r.x) - half('v', r.x + r.w)) / M, nh = Math.max(0, r.h - half('h', r.y) - half('h', r.y + r.h)) / M;
    const holes = sum(f.walls.filter(w => w.rooms.includes(r.id)).flatMap(w => w.openings), o => Math.min(o.h, f.ceiling) * o.w / M2);
    return { ...r, floor: f.name, fi: f.index, nw, nh, net: nw * nh, peri: 2 * (nw + nh), wall: Math.max(0, 2 * (nw + nh) * f.ceiling / M - holes) };
  }));
  const by = (...t) => rooms.filter(r => t.includes(r.type)), baths = by('bath'), wets = by('bath', 'utility', 'boiler');
  const upper = floors.slice(1), upperArea = sum(upper, f => f.area - sum(f.rooms.filter(r => r.type === 'stairs' || r.type === 'lift'), r => r.area));
  const A = f1?.area ? sum(f1.rects, r => r.w * r.h) / M2 : 0, P = d.q.extPerimeter;
  const corners = sum(floors, f => sum(f.loops, l => l.length)), corners1 = f1 ? sum(f1.loops, l => l.length) : 0;
  const roof = d.mainRoof, R = roofLines(roof), flats = d.roofs.filter(r => r.type === '평지붕'), pitched = d.roofs.filter(r => r.type !== '평지붕');
  const flatArea = sum(flats, r => sum(r.rects, q => q.w * q.h) / M2), flatPeri = sum(flats, r => sum(r.loops, loopLen));
  const extOpen = opens.filter(o => o.ext);
  return splitMeasure({ project, d, H, sys, wood: sys === '목구조', steel: sys === '경량철골', rc: sys === '철근콘크리트', brick: sys === '조적',
    heavy: sys === '철근콘크리트' || sys === '조적', F, fin: H.finishes, site: project.site, q: d.q, n: floors.length, floors, upper, upperArea, tExt,
    A, P, corners, corners1, slabOut: A ? A + P * tExt / 2 + tExt ** 2 : 0, // 외벽 바깥선까지 넓힌 기초판(직각 다각형은 볼록−오목 모서리가 항상 4)
    outset: x => A ? A + P * (tExt / 2 + x) + 4 * (tExt / 2 + x) ** 2 : 0, gross: d.areas.gross, opens, extOpen,
    windows: opens.filter(o => o.kind === 'window'), extDoors: extOpen.filter(o => o.kind === 'door'), inDoors: opens.filter(o => o.kind === 'door' && !o.ext),
    // 바깥 판재가 실제로 덮는 넓이: 벽 중심선 면적+바깥 모서리 폭+기초판까지 내려온 밑단
    skin: d.q.extWallNet + P * FLOOR_BUILDUP + 4 * tExt * sum(floors, f => f.height / M),
    openPeri: sum(extOpen.filter(o => o.kind !== 'open'), o => 2 * (o.w + o.h) / M), rooms, by, baths, wets, roof, R, flats, pitched, flatArea, flatPeri,
    pitchedArea: sum(pitched, r => r.area), dryFloor: sum(rooms.filter(r => !wets.includes(r) && !['entry', 'stairs', 'lift'].includes(r.type)), r => r.net),
    heatFloor: sum(rooms.filter(r => !['stairs', 'lift', 'boiler', 'storage', 'entry'].includes(r.type)), r => r.net), ceil: sum(rooms.filter(r => r.type !== 'lift'), r => r.net),
    bathWall: sum(baths, r => r.wall), kitchen: by('kitchen')[0] || null, stairs: Math.max(0, floors.length - 1),
    persons: Math.max(2, by('bed', 'master').length + 1) }); // 집이 여럿이거나 가게가 있으면 boq/complex.js 가 나눠 준다
}
const loopLen = l => sum(l, (p) => { const q = l[(l.indexOf(p) + 1) % l.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) / M; });
/** 처마·박공·용마루 길이(m). 처마 외곽선에서 용마루와 나란한 변=처마, 직각인 변=박공 */
function roofLines(r) {
  if (!r) return { eave: 0, high: 0, verge: 0, ridge: 0, hip: 0, valley: 0, span: 0 };
  if (r.wings?.length > 1) { // ㄱ·ㄷ자: 지붕 평면도와 같은 조각에서 잰다
    const G = roofGeom(r), k = Math.hypot(1, r.pitch), kd = Math.sqrt(1 + r.pitch ** 2 / 2), of = t => sum(G.lines.filter(l => l.kind === t), l => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / M), E = [0, 0];
    for (const f of G.facets) for (const [p, q] of f.edges) { const v = Math.abs((q[0] - p[0]) * f.g[0] + (q[1] - p[1]) * f.g[1]) / M; v > 0.001 ? E[1] += v * k : E[0] += Math.hypot(q[0] - p[0], q[1] - p[1]) / M; }
    return { eave: E[0], high: 0, verge: E[1], ridge: of('ridge'), hip: of('hip') * kd, valley: of('valley') * kd, span: Math.max(...r.wings.map(w => r.type === '모임' ? Math.min(w.rect.w, w.rect.h) : w.ridge === 'x' ? w.rect.h : w.rect.w)) / 2 / M };
  }
  return { valley: 0, ...plainLines(r) };
}
function plainLines(r) {
  let x = 0, y = 0; r.loops.forEach(l => l.forEach((p, i) => { const q = l[(i + 1) % l.length]; x += Math.abs(q[0] - p[0]) / M; y += Math.abs(q[1] - p[1]) / M; }));
  const b = r.bbox, W = b.w / M, D = b.h / M, ov = r.overhang / M, k = Math.hypot(1, r.pitch);
  if (r.type === '박공') { const X = r.ridge !== 'y'; return X ? { eave: x, high: 0, verge: y * k, ridge: W + 2 * ov, hip: 0, span: D / 2 } : { eave: y, high: 0, verge: x * k, ridge: D + 2 * ov, hip: 0, span: W / 2 }; }
  if (r.type === '모임') return { eave: x + y, high: 0, verge: 0, ridge: Math.abs(W - D), hip: 4 * (Math.min(W, D) / 2 + ov) * Math.hypot(1, 1, r.pitch), span: Math.min(W, D) / 2 };
  if (r.type === '외쪽') { const h = !'EW'.includes(r.low || 'S'); return { eave: (h ? x : y) / 2, high: (h ? x : y) / 2, verge: (h ? y : x) * k, ridge: 0, hip: 0, span: h ? D : W }; }
  return { eave: 0, high: 0, verge: 0, ridge: 0, hip: 0, span: Math.min(W, D) };
}

/** computeBOQ(project, d) → 품목 배열. 같은 집이면 항상 같은 id·순서 */
export function computeBOQ(project, d) {
  const m = measure(project, d), out = [], seen = new Set();
  if (!m.A) return out;
  // 외쪽 지붕의 낮은 쪽은 derive 결과에 없어서 여기서 채움
  if (m.roof?.type === '외쪽') m.R = roofLines({ ...m.roof, low: m.H.roof.low });
  if (m.roof?.type === '박공' && !(m.roof.wings?.length > 1)) m.R = roofLines({ ...m.roof, ridge: m.H.roof.ridge });
  /** add(id, stage, group, name, spec, unit, qty, 옵션) — per: 주문단위 1개에 들어가는 unit 수 */
  const add = (id, stage, group, name, spec, unit, qty, { waste = 0, per = 1, ou = unit, price = 0, labor = 0, lead = 2, where = '건재상', tip = '', f = '' }) => {
    if (!(qty > 0) || !Number.isFinite(qty)) return;
    if (seen.has(id)) throw new Error('물량표 id 중복: ' + id); seen.add(id);
    const orderQty = Math.max(1, Math.ceil(+(qty * (1 + waste / 100) / per).toFixed(6)));
    out.push({ id, stage, group, name, spec, unit, qty: +qty.toFixed(2), waste, orderQty, orderUnit: ou, price, amount: orderQty * price, labor, laborAmount: Math.round(qty * labor), lead, where, tip,
      formula: `${f || `집 한 채 기준 ${num(qty)}${unit}`}${waste ? `, 할증 ${waste}%` : ''}${per !== 1 ? `, 1${ou}=${num(per, 2)}${unit}` : ''} → ${num(orderQty)}${ou}` });
  };
  const inHome = fn => (_, a) => { if (!m.cx) fn(m, a); else if (m.cx.nh) fn(m.home, a); }; // 집 안 품목은 집만 모아서 센다(가게·공용에는 온돌·주방 없음)
  [groundItems, frameItems, roofItems, envelopeItems, inHome(mepItems), inHome(interiorItems), outsideItems, liftItems, complexItems].forEach(fn => fn(m, add));
  const at = i => ORDER.indexOf(i.stage);
  return out.map((v, i) => [v, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(v => v[0]);
}

/** 화면에서 고친 단가 덮어쓰기. prices = {id: 원/주문단위}. 원본은 건드리지 않음 */
export function applyPrices(boq, prices = {}) {
  return boq.map(i => { const v = prices?.[i.id]; if (v === undefined || v === null || v === '' || !Number.isFinite(+v) || +v < 0) return i;
    return { ...i, price: +v, amount: Math.round(i.orderQty * +v), basePrice: i.price, edited: true }; });
}
