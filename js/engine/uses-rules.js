// 집이 여럿이거나 가게가 있는 건물(땅콩집·다가구·빌라·상가주택·상가)의 법규. 순수 함수(DOM 금지). 단독주택은 여기를 지나지 않는다.
// 확인 방법: 2027-01-01 국가법령정보센터 현행 전문과 대조. 시·군·구 조례와 국토부·환경부·소방청 고시는 대조하지 않았다(그런 값은 known).
// 건축법 시행령 별표 1(2026-11-12 시행)에서 다가구·다세대 크기가 바뀌었다: 다가구 3개 층→4개 층, 둘 다 660㎡ 이하→1천㎡ 미만.
import { unionRects, wallThickness } from '../core/model.js';
import { unitsOf, unitIndex, unitSummary, pilotiOf } from '../core/units.js';
import { USES, useId, useOf, isComplex } from '../data/uses.js';
import { roadNeeds, parkingSpots, edgeGaps, pointIn } from './sitegeo.js';
import { hasLift, liftOf } from './lift.js';
import { bld } from '../drawings/units.js';

export const USES_AS_OF = '2027-01-01';
/** 집으로 쓰는 한 동의 한도(별표 1) */
export const HOME_MAX = { area: 1000, floors: 4, multi: 19 };
const n = (v, k = 1) => Number(v.toFixed(k)).toLocaleString('ko-KR'), m = mm => n(mm / 1000, 2) + 'm', sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
const HABIT = ['living', 'kitchen', 'bed', 'master', 'study', 'shop', 'office'], jo = (w, a, b) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? a : b);

/* ---------- 이 건물의 사실 ---------- */
/** 전용면적: 바깥벽·세대 경계벽의 안쪽 면으로 잰 넓이(㎡). 집 안 칸막이는 넣는다 */
function netOf(d, u, of) {
  return sum(d.floors, f => { const rs = u.rooms.filter(r => r.f.index === f.index); if (!rs.length) return 0;
    const edge = f.walls.filter(w => w.rooms.some(id => of.get(id) === u) && (w.ext || of.get(w.rooms[0]) !== of.get(w.rooms[1]))).map(w => { const e = w.thick / 2; return w.dir === 'h' ? { x: w.a - e, y: w.at - e, w: w.b - w.a + 2 * e, h: w.thick } : { x: w.at - e, y: w.a - e, w: w.thick, h: w.b - w.a + 2 * e }; });
    return sum(unionRects(rs.map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h })), edge), r => r.w * r.h) / 1e6; });
}
const memo = new WeakMap();
/**
 * 법규가 쓰는 건물 사실. d 에 평면이 없으면(넓이만 아는 가짜 d) real=false 이고 종류의 최소값으로 어림한다.
 * → {use, U, real, units, homes, shops, nh, ns, homeArea(공용 몫 포함 주택 바닥면적), shopArea(공용 몫 포함), ownShop, homeFloors, gross, floors, piloti:㎡, joint 공동주택, multi 다가구, single 집이 한 채뿐인 상가주택, strict 소방법의 특정소방대상물}
 */
export function useFacts(project, d) {
  const use = useId(project), c = memo.get(d); if (c?.use === use) return c;
  const U = useOf(project), gross = d.areas?.gross || 0, floors = d.areas?.floors || 1, real = !!d.floors?.length && !!d.floors[0].rooms, v = { use, U, real, gross, floors, units: [], homes: [], shops: [], piloti: 0 };
  if (real) {
    const units = unitsOf(d), s = unitSummary(units), of = unitIndex(units), own = s.homeArea + s.shopArea || 1; units.forEach(u => { u.net ??= netOf(d, u, of); });
    Object.assign(v, { units, homes: s.homes, shops: s.shops, commons: s.commons, nh: s.homes.length, ns: s.shops.length, ownShop: s.shopArea, homeArea: gross * s.homeArea / own, shopArea: gross * s.shopArea / own, homeFloors: s.homeFloors, piloti: pilotiOf(d, unionRects).area, homeDown: s.homes.some(u => u.floors.includes(0)) });
  } else {
    const shopFloor = U.shops[0] ? (U.homes[1] ? gross / floors : gross) : 0; Object.assign(v, { commons: [], nh: U.homes[0], ns: U.shops[0], ownShop: shopFloor, homeArea: gross - shopFloor, shopArea: shopFloor, homeFloors: U.homes[1] ? Math.max(1, floors - (U.shops[0] ? 1 : 0)) : 0 });
  }
  v.joint = use === 'villa' || use === 'shopvilla'; v.single = use === 'shophouse' && real && v.nh === 1; v.multi = ['duplex', 'multi', 'shophouse'].includes(use) && !v.single; v.strict = !['duplex', 'multi'].includes(use);
  if (real) memo.set(d, v); return v;
}
/** 서류에 적는 주용도 */
export function legalUse(project, d) { const U = useOf(project); return isComplex(project) && d && useFacts(project, d).single ? '단독주택 및 제1·2종 근린생활시설' : U.legal; }
/** 서류용 세대 수·가게 수 글자. 예: '10가구', '8세대, 근린생활시설 2개소' */
export function unitText(project, d) {
  if (!isComplex(project)) return '1가구'; const F = useFacts(project, d); return [F.nh && `${F.nh}${F.joint ? '세대' : '가구'}`, F.ns && `근린생활시설 ${F.ns}개소`].filter(Boolean).join(', ') || '(미확인)';
}
/** 층별 용도(공식 글자) */
export function floorUse(project, d, f) {
  if (!isComplex(project)) return '단독주택'; const F = useFacts(project, d), k = new Set(F.units.filter(u => u.floors.includes(f.index)).map(u => u.kind)), home = F.joint ? '다세대주택' : F.single ? '단독주택' : '다가구주택';
  return [k.has('shop') && '근린생활시설', k.has('home') && home].filter(Boolean).join(', ') || (k.has('common') ? '계단실(공용)' : home);
}

/* ---------- 주차 ---------- */
/** 주택건설기준 등에 관한 규정 제27조 표: 전용 85㎡ 이하 / 초과 주택이 몇 ㎡마다 1대인지 */
export const PARK_RATE = { a: { name: '특별시', s: 75, l: 65 }, b: { name: '광역시·특별자치시·수도권 시', s: 85, l: 70 }, c: { name: '그 밖의 시·수도권 군', s: 95, l: 75 }, d: { name: '그 밖의 지역', s: 110, l: 85 } };
/** 주소로 지역 칸을 고른다. 모르면 가장 빡빡한 특별시 */
export function parkTier(project) {
  const a = project.meta?.address || '', metro = /경기|인천/.test(a); if (/서울|특별시/.test(a)) return 'a'; if (/군(\s|$)/.test(a)) return metro ? 'c' : 'd';
  if (/광역시|세종|특별자치시|(부산|대구|인천|대전|울산)(\s|$)/.test(a) || metro && /시(\s|$)/.test(a)) return 'b'; return /[가-힣]시(\s|$)/.test(a) ? 'c' : 'a';
}
const plainCars = a => a <= 50 ? 0 : a <= 150 ? 1 : 1 + Math.round((a - 150) / 100), dot1 = v => Math.floor(v * 10 + 1e-6) / 10;
/** 부설주차장 대수 → {cars, parts:[{name, n, why}], tier, law, note}. 단독주택은 예전 parkingNeed 값 그대로 */
export function parkingFor(project, d) {
  const gross = d.areas.gross, law = '주차장법 시행령 별표 1';
  if (!isComplex(project)) { const cars = plainCars(gross); return { cars, parts: [{ name: '집', n: cars, why: `연면적 ${n(gross)}㎡` }], tier: '', law, note: '' }; }
  const F = useFacts(project, d), tier = parkTier(project), R = PARK_RATE[tier], parts = []; let homeCars = 0;
  if (F.single) { homeCars = F.homeArea <= 50 ? F.homeArea / 100 : 1 + Math.max(0, F.homeArea - 150) / 100; parts.push({ name: '집', n: dot1(homeCars), why: `집 한 채 ${n(F.homeArea)}㎡` }); homeCars = dot1(homeCars); }
  else if (F.nh) {
    const nets = F.real ? F.homes.map(u => u.net) : Array.from({ length: F.nh }, () => F.homeArea * .8 / F.nh), byArea = sum(nets, a => a / (a <= 85 ? R.s : R.l)), byHome = sum(nets, a => a <= 60 ? .7 : 1); homeCars = Math.ceil(Math.max(byArea, byHome) - 1e-6);
    parts.push({ name: '집', n: homeCars, why: byHome >= byArea ? `전용 60㎡ 이하는 한 집 0.7대, 넘으면 1대씩. ${F.nh}집 합계 ${n(byHome)}대` : `전용면적 ${R.s}㎡(85㎡ 넘는 집은 ${R.l}㎡)마다 1대. 합계 ${n(byArea)}대` });
  }
  const shopN = F.ns ? dot1(F.shopArea / 200) : 0; if (F.ns) parts.push({ name: '가게', n: shopN, why: `시설면적 ${n(F.shopArea)}㎡ ÷ 200㎡` });
  const all = homeCars + shopN, cars = all < 1 ? 0 : Math.floor(all + .5 + 1e-6);
  return { cars, parts, tier: R.name, law: law + (F.nh && !F.single ? ', 주택건설기준 등에 관한 규정 제27조' : ''), note: '시·군·구 주차장 조례가 더 많이 두라고 하는 곳이 흔해. 가게 업종이 바뀌어도 대수가 달라져.' };
}
/** 면적만 정했을 때의 대수 어림(땅 화면). 지금 평면의 집 크기와 가게 비율이 그대로라고 본다 */
export function parkingAt(project, gross, floors, d = null) {
  if (!isComplex(project)) return plainCars(gross); const F = d && useFacts(project, d);
  if (F?.real && F.gross > 1 && (F.nh || F.ns)) { const P = parkingFor(project, d), all = sum(P.parts, x => x.n) * gross / F.gross; return all < 1 ? 0 : Math.round(all); }
  const U = useOf(project), R = PARK_RATE[parkTier(project)], shop = U.shops[0] ? U.homes[1] ? gross / Math.max(1, floors) : gross : 0, homes = U.homes[1] ? Math.min(U.homes[1], Math.max(U.homes[0], Math.floor((gross - shop) * .8 / 60))) : 0, all = Math.ceil(Math.max((gross - shop) * .8 / R.s, homes * .7)) * (homes ? 1 : 0) + dot1(shop / 200); return all < 1 ? 0 : Math.round(all);
}

/* ---------- 용도지역 ---------- */
// 국토계획법 시행령 별표 2~22. 칸 순서: 다가구, 다세대, 1종 근생, 2종 근생. o 됨 | c 조례 확인 | x 안 됨
const ZU = { '제1종전용주거지역': 'ccox', '제2종전용주거지역': 'ooox', '제1종일반주거지역': 'oooc', '제2종일반주거지역': 'oooc', '제3종일반주거지역': 'oooc', '준주거지역': 'oooo', '중심상업지역': 'xxoo', '일반상업지역': 'ccoo', '근린상업지역': 'ocoo', '유통상업지역': 'xxoc', '전용공업지역': 'xxoo', '일반공업지역': 'cxoo', '준공업지역': 'ccoo',
  '보전녹지지역': 'xxcx', '생산녹지지역': 'ococ', '자연녹지지역': 'ocoo', '보전관리지역': 'oxcc', '생산관리지역': 'occc', '계획관리지역': 'occc', '농림지역': 'xxcc', '자연환경보전지역': 'xxcx' };
const ZTXT = { o: '돼', c: '조례 확인', x: '안 돼' }, WORST = { o: 0, c: 1, x: 2 };
/** 주차 칸이 실제로 어디에 들어가나(땅 좌표). under=필로티 아래, yard=마당. need를 안 주면 필요한 대수만큼 */
export function parkingLayout(project, d, need = parkingFor(project, d).cars) {
  const p = project.house.pos, under = bld(project, d).stalls.map(({ box: b }) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => [x + p.x, y + p.y]));
  const more = Math.max(0, need - under.length); return { need, under, yard: more || !under.length ? parkingSpots(project, d, Math.max(1, more)) : [] };
}
/** 이 종류가 용도지역에 되나 → {k:'o'|'c'|'x', parts:[[이름, k]]} */
export function zoneFit(zone, F) {
  const z = ZU[zone] || 'cccc', mix = F.ns && F.nh, parts = []; let multi = F.single && z[0] === 'x' && !/공업/.test(zone) ? 'c' : z[0], joint = z[1]; if (zone === '중심상업지역' && mix) multi = joint = 'c'; // 다른 용도와 섞이면 금지 목록에서 빠진다
  if (F.nh) parts.push(F.joint ? ['다세대주택', joint] : [F.single ? '단독주택' : '다가구주택', multi]); if (F.ns) parts.push(['가게·사무실(1종)', z[2]], ['식당·학원 등(2종)', z[3]]);
  const must = parts.filter(([t]) => !/2종/.test(t)), k = must.reduce((a, [, b]) => WORST[b] > WORST[a] ? b : a, 'o'); return { k: k === 'o' && parts.some(([, b]) => b !== 'o') ? 'c' : k, parts };
}

/* ---------- 인허가 경로 ---------- */
/** permitPath 결과를 종류에 맞게 고친다. d 는 {areas:{gross,floors}} 만 있어도 된다 */
export function usePermit(project, d, base) {
  const F = useFacts(project, d), U = F.U, g = F.gross, small = g <= 200, report = base.type === '건축신고', nm = U.name.replace(/\(.*\)$/, '');
  const ok = small && (F.use === 'shop' || F.single), who = F.joint ? '공동주택' : '다가구주택';
  const selfBuild = { ok, law: '건설산업기본법 제41조, 시행령 제36조', why: ok ? `연면적 ${n(g)}㎡. 200㎡ 이하이고 ${F.single ? '집이 한 채뿐인 상가주택' : '동네 가게·사무실'}이라 건축주가 직접 지어도 돼. 학원·병원·어린이집·숙박·유흥주점이 들어가면 작아도 안 돼. 건축분야 건설기술인 1명을 현장관리인으로 둬야 해`
    : small ? `${jo(who, '은', '는')} 200㎡ 이하로 작아도 건축주가 직접 못 지어. 등록된 건설사업자에게 맡겨야 해. 어기면 3년 이하 징역 또는 3천만원 이하 벌금` : `연면적 ${n(g)}㎡. 200㎡를 넘으면 건설사업자에게 맡겨야 해${F.nh && !F.single ? `. ${jo(who, '은', '는')} 줄여도 직접 시공이 안 돼` : ''}. 어기면 3년 이하 징역 또는 3천만원 이하 벌금` };
  const designated = !report && (F.nh > 0 && !F.single || ok);
  const supervision = report ? '신고 대상이라 건축사 공사감리는 의무가 아니야. 그래도 기초·골조 때는 건축사 점검을 따로 맡겨. 집이 섞인 건물이면 건축과에 한 번 확인해'
    : designated ? `시·군·구(허가권자)가 감리자를 골라 줘. ${F.nh && !F.single ? '세놓거나 파는 집은 가게와 섞여 있어도 이 제도를 따라' : '작은 건물을 건축주가 직접 지을 때도 이 제도를 따라'}. 착공신고 전에 지정 신청부터 해. 설계한 건축사는 보통 감리를 못 해` : '허가 대상이라 건축사 공사감리가 필요해. 200㎡를 넘는 이 건물은 건축주가 감리자를 정해';
  const fire = fireConsent(F, report), steps = base.steps.map(s => ({ ...s })), at = id => steps.findIndex(s => s.id === id), put = (id, after, s) => steps.splice(at(id) + after, 0, s);
  const set = (id, o) => { const i = at(id); if (i >= 0) Object.assign(steps[i], o); };
  set('design', { desc: '집·가게 배치, 주차, 계단, 소방까지 건축사가 법규를 맞춰 완성. 구조기술사와 소방·전기 설계자가 같이 들어와' });
  if (fire.k !== 'no') put('permit', 1, { id: 'fire-consent', name: fire.k === 'need' ? '소방서 동의' : '소방서 동의 대상인지 확인', who: '허가권자가 소방서에 요청', time: '허가 심사 중', desc: '소방시설 도면을 건축허가 서류와 같이 내. 사용승인 때도 소방서 확인을 받아' });
  if (designated) set('supervisor', { name: '감리자 지정 신청', who: '건축주가 허가권자에게', time: '착공신고 전. 신청 뒤 7일 안에 지정', desc: '지정된 감리자와 계약하고 착공신고 때 감리 계약서를 내. 설계자가 공사에 참여한다는 계획서와 계약서도 같이 내' });
  set('start', { desc: `구조안전 확인서류, ${ok ? '현장관리인 지정, ' : '시공사 계약서, '}${designated ? '감리 계약서, ' : ''}산재보험 성립신고` });
  set('inspect', { who: ok ? '건축주·현장관리인·감리자' : '시공사·감리자', desc: F.piloti > .5 && F.floors >= 3 ? '철근, 단열, 방수는 덮기 전에 사진. 필로티는 기초와 기둥·전이보 철근을 사진과 영상으로 남기는 게 의무야' : steps[at('inspect')]?.desc });
  set('approval', { desc: `이게 나와야 들어가 살거나 장사할 수 있어. ${F.strict ? '소방시설 완공검사, ' : ''}정화조·전기·가스·통신 검사 증명을 같이 내` });
  if (F.joint) { put('tax', 0, { id: 'ledger', name: '집합건축물대장 등록', who: '건축주·건축사', time: '다 지은 뒤 1개월 안', desc: '집마다 전유부분(내 것)과 공용부분을 나눠 대장에 올려. 전부 한꺼번에 신청해야 해' }); set('tax', { name: '취득세와 구분등기', desc: '취득세를 내고 집마다 소유권 보존등기를 해. 그래야 한 채씩 팔 수 있어' }); }
  if (F.nh && F.use !== 'duplex' || F.use === 'duplex') steps.push({ id: 'rent', name: '임대사업자 등록(고르는 것)', who: '건축주', time: '허가받은 뒤부터 가능', desc: '의무는 아니야. 등록하면 세금 혜택이 있는 대신 정해진 기간 동안 세를 놓고 임대료도 조금씩만 올려야 해. 세무서와 구청에 먼저 물어봐' });
  return { ...base, architectNote: base.architectNote.replace('새로 짓는 집의 설계', '새로 짓는 건물의 설계'), supervision, selfBuild, steps, use: F.use, designated, fire, name: nm, law: '건축법 제11조·제14조·제23조·제25조, 시행령 제19조의2, 건설산업기본법 제41조' };
}
/** 소방 동의: need 대상 | maybe 확인 | no */
export function fireConsent(F, report) {
  if (report) return { k: 'no', why: '건축신고는 소방서 동의를 받지 않아. 시·군·구가 소방서에 알리기만 해' };
  if (F.joint) return { k: 'need', why: '다세대주택은 크기와 상관없이 소방서 동의 대상이야' };
  const big = F.gross >= 400, car = F.piloti > .5; if (!F.strict) return big || car ? { k: 'maybe', why: '다가구주택은 소방법에서 다르게 다뤄. 400㎡ 이상이거나 주차 층이 있으면 소방서에 물어봐' } : { k: 'no', why: '400㎡보다 작고 주차 층도 없어' };
  return big ? { k: 'need', why: '연면적 400㎡ 이상이라 대상이야' } : car ? { k: 'maybe', why: '주차로 쓰는 층이 있으면 작아도 대상이야. 소화기와 피난기구만 다는 건물은 빠질 수 있어' } : { k: 'no', why: '400㎡보다 작고 주차 층도 없어. 지하나 창 없는 층이 150㎡ 이상이면 대상이 돼' };
}

/* ---------- 창에서 경계까지 ---------- */
/** 공동주택 채광: 방 창이 있는 벽에서 똑바로 나가 이웃 경계까지. 도로는 중심선까지 → 가장 나쁜 곳 {dist, name, h} */
function windowGap(project, d, F) {
  const s = project.site, P = s.poly, hp = project.house.pos, half = wallThickness(project.house.system, true, s.climate) / 2, top = d.areas.eaveHeight + (project.house.roof.type === '평지붕' ? 600 : 0), ids = new Set(F.homes.flatMap(u => u.rooms.filter(r => HABIT.includes(r.type)).map(r => r.f.index + r.id))); let worst = null;
  for (const f of d.floors) for (const w of f.walls) { if (!w.ext || !w.rooms.some(id => ids.has(f.index + id)) || !w.openings.some(o => o.kind === 'window')) continue;
    const dir = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[w.face]; if (!dir) continue;
    for (const o of w.openings) { if (o.kind !== 'window') continue; const p = [o.x + hp.x + dir[0] * half, o.y + hp.y + dir[1] * half]; if (!pointIn(p, P)) continue; let dist = Infinity;
      P.forEach((a, i) => { const b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dir[0] * ey - dir[1] * ex; if (Math.abs(den) < 1e-9) return; const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den, k = ((a[0] - p[0]) * dir[1] - (a[1] - p[1]) * dir[0]) / den; if (k < 0 || k > 1 || t < 0) return; const r = s.roads.find(q => q.edge === i); dist = Math.min(dist, t + (r ? r.width / 2 : 0)); });
      if (dist < (worst?.dist ?? Infinity)) worst = { dist, name: `${f.name} ${f.rooms.find(r => w.rooms.includes(r.id))?.name || ''}`.trim(), h: top }; } }
  return worst;
}

/* ---------- 판정 ---------- */
/** 단독주택용 판정 out 을 이 건물에 맞게 바꾸고 더한다. out 을 돌려준다 */
export function useRules(project, d, out, pp) {
  const F = useFacts(project, d), { U, nh, ns, gross, floors, joint, multi } = F, H = project.house, s = project.site, rc = H.system === '철근콘크리트', wood = H.system === '목구조', G = '건물 종류', GS = '구조와 행정', GI = '집 안', GF = '불과 피난';
  const row = (id, group, title, status, value, limit, why, fix, law, src = 'checked') => ({ id, group, title, status, value: String(value), limit: String(limit), why, fix, law, src, asOf: USES_AS_OF });
  const top = [], more = [], swap = (id, ...a) => { const i = out.findIndex(r => r.id === id), r = row(id, ...a); i < 0 ? more.push(r) : out[i] = r; }, drop = id => { const i = out.findIndex(r => r.id === id); if (i >= 0) out.splice(i, 1); }, add = (...a) => more.push(row(...a)), patch = (id, o) => { const r = out.find(x => x.id === id); if (r) Object.assign(r, o); };
  if (!d.footprint.length) return out;
  const B = bld(project, d), P = parkingFor(project, d), pil = F.piloti > .5, nmHome = joint ? '다세대주택' : '다가구주택';

  /* 1. 종류에 맞나 */
  const inR = (v, [a, b]) => v >= a && v <= b, fit = inR(nh, U.homes) && inR(ns, U.shops), really = nh === 0 ? ns ? 'shop' : '' : ns ? joint ? 'shopvilla' : 'shophouse' : nh === 1 ? 'house' : nh === 2 && !joint ? 'duplex' : joint ? 'villa' : 'multi';
  top.push(row('use-fit', G, '고른 종류와 평면', fit ? 'ok' : 'fail', [nh && `집 ${nh}채`, ns && `가게 ${ns}칸`].filter(Boolean).join(', ') || '집도 가게도 없음', `${U.name}: 집 ${U.homes[0] === U.homes[1] ? U.homes[0] : `${U.homes[0]}~${U.homes[1]}`}채, 가게 ${U.shops[1] ? `${U.shops[0]}칸부터` : '없음'}`, '현관문과 유리문을 기준으로 집과 가게를 세었어. 종류가 달라지면 세금, 주차, 소방, 팔 수 있는지까지 다 바뀌어.', fit ? '현관문을 더하거나 없애면 집 수가 바뀌니 고칠 때마다 봐.' : really && really !== F.use ? `건물 종류를 ${USES[really].name}로 바꾸거나 평면을 고쳐.` : '집마다 현관문, 가게마다 유리문이 있는지 평면에서 확인해.', '건축법 시행령 별표 1'));
  if (nh && !F.single) {
    const a = F.homeArea, hf = F.homeFloors, big = a >= HOME_MAX.area, high = hf > HOME_MAX.floors;
    top.push(row('use-area', G, '집으로 쓰는 넓이', big ? 'fail' : a > 950 ? 'warn' : 'ok', n(a) + '㎡', '1,000㎡ 미만', `${nmHome}은 한 동에서 집으로 쓰는 바닥을 다 더해 1,000㎡보다 작아야 해. 계단 같은 공용 몫도 넣고 주차장은 빼. 2026년 11월 12일부터 바뀐 기준이야(전에는 660㎡ 이하).`, big ? joint ? `1,000㎡부터는 연립주택이야. 띄우는 거리가 더 늘어. ${n(a - HOME_MAX.area + 1)}㎡ 줄이거나 연립으로 건축사와 다시 봐.` : `${n(a - HOME_MAX.area + 1)}㎡ 줄여. 못 줄이면 다가구가 아니라 공동주택으로 다시 봐야 해.` : `앞으로 ${n(HOME_MAX.area - a)}㎡ 여유 있어.`, '건축법 시행령 별표 1 제1호·제2호(2026-11-12 시행)'));
    top.push(row('use-floors', G, '집으로 쓰는 층수', high ? 'fail' : 'ok', `${hf}개 층`, '4개 층 이하', `집이 있는 층만 세. ${pil && F.homeDown ? '1층에 필로티 주차장이 있어도 나머지에 집이 있으면 1층도 세.' : pil || ns ? '1층이 필로티 주차장이고 나머지를 가게로 쓰면 그 층은 빼. 가게만 있는 층도 빼.' : '지하층은 빼.'} 다가구는 전에 3개 층까지였는데 2026년 11월 12일부터 4개 층이야.`, high ? '집이 있는 층이 5개부터는 아파트야. 규칙이 훨씬 많아져. 층을 줄이거나 아래층을 가게로 바꿔.' : '층을 더 올리기 전에 이 숫자부터 봐.', '건축법 시행령 별표 1 제1호·제2호(2026-11-12 시행)'));
    if (multi) top.push(row('use-homes', G, '한 땅의 집 수', nh > HOME_MAX.multi ? 'fail' : 'ok', `${nh}채`, '19채 이하', '다가구주택은 같은 땅에 있는 건물을 다 더해 19집까지야.', nh > HOME_MAX.multi ? '집 수를 줄이거나 다세대주택으로 바꿔.' : '집을 나눠 팔 수는 없어. 한 채씩 팔고 싶으면 다세대주택으로 시작해.', '건축법 시행령 별표 1 제1호다목'));
    if (joint) top.push(row('use-plan-approval', G, '주택 사업 승인', nh >= 30 ? 'fail' : 'ok', `${nh}세대`, '30세대 미만이면 건축허가', '공동주택이 30세대부터는 건축허가가 아니라 주택법 사업계획승인을 받아야 해. 정한 조건을 갖춘 다세대는 50세대까지 늦춰져.', nh >= 30 ? '세대를 줄이거나 등록한 주택건설사업자와 해.' : '옆 땅에 나눠 지어도 가족 이름이면 합쳐서 셀 수 있어.', '주택법 제15조, 시행령 제27조'));
  }
  if (ns) { const max = Math.max(...F.shops.map(u => u.area)), office = sum(F.shops.flatMap(u => u.rooms).filter(r => r.type === 'office'), r => r.area);
    top.push(row('shop-size', G, '동네 가게로 볼 수 있는 크기', F.ownShop >= 1000 || office >= 500 ? 'warn' : 'info', `가게 합계 ${n(F.ownShop)}㎡, 큰 칸 ${n(max)}㎡`, '소매점 1,000㎡, 사무소·학원·헬스장 500㎡, 카페·빵집 300㎡(1종) 미만', '같은 가게라도 넓어지면 법에서 부르는 이름이 달라져. 사무소 500㎡, 소매점 1,000㎡부터는 동네 가게가 아니라 업무시설·판매시설이야. 일반음식점은 크기와 상관없이 2종이야.', F.ownShop >= 1000 || office >= 500 ? '업종별로 넓이를 나눠 적고 건축과에 용도를 물어봐.' : '들어올 업종을 허가 전에 정해. 나중에 바꾸면 용도변경이 필요할 수 있어.', '건축법 시행령 별표 1 제3호·제4호')); }
  top.push(row('use-sale', G, '나눠 팔 수 있나', 'info', joint ? '집마다 따로' : F.use === 'shop' ? '나눠 등기하면 가능' : '통째로만', joint ? '구분등기' : '한 사람 소유', joint ? '집마다 등기가 따로라 한 채씩 팔 수 있어. 대신 판 뒤에도 하자를 고쳐 줄 책임이 남아.' : F.use === 'shop' ? '칸마다 벽으로 나뉘어 따로 쓸 수 있으면 나눠 등기할 수 있어.' : '건물 전체가 한 등기야. 세는 놓을 수 있지만 한 집만 떼어 팔 수는 없어.', joint ? '호수, 전유면적, 공용 지분을 허가 도면에서부터 정해.' : '나중에 나눠 팔 생각이면 처음부터 종류를 바꿔. 다 짓고 바꾸면 주차와 소방을 다시 맞춰야 해.', '집합건물법 제1조·제9조·제54조'));

  /* 2. 땅 */
  const Z = zoneFit(s.zone, F); swap('zone-use', '땅에 집이 되나', '용도지역(땅의 쓰임새)', Z.k === 'o' ? 'ok' : Z.k === 'c' ? 'warn' : 'fail', s.zone, `${U.name} 허용 지역`, `나라가 땅마다 지을 수 있는 건물을 정해 놨어. 여기서는 ${Z.parts.map(([a, k]) => `${a} ${ZTXT[k]}`).join(', ')}.${s.zone === '제1종일반주거지역' && nh ? ' 아파트는 안 되는 곳이야.' : ''}`, Z.k === 'o' ? '시·군 도시계획조례에 추가 제한이 없는지만 확인해.' : Z.k === 'c' ? '시·군 도시계획조례에서 이 건물이 되는지 보고 건축과에 전화해. 가게는 업종까지 말해.' : '이 땅에는 안 돼. 건물 종류를 바꾸거나 다른 땅을 찾아.', '국토계획법 시행령 제71조, 별표 2~22');
  patch('floor-cap', { asOf: USES_AS_OF });
  if (out.find(r => r.id === 'floor-cap')?.status === 'fail' && joint && s.zone === '제1종일반주거지역') patch('floor-cap', { fix: '4층으로 줄여. 건축위원회 심의를 받은 단지형 다세대주택은 5층까지 되는 길이 있으니 건축사에게 물어봐.' });
  patch('farm-1000', { limit: '다가구·다세대 불가' });

  /* 3. 인허가 */
  swap('selfbuild', '집 크기', '직접 지을 수 있나', pp.selfBuild.ok ? gross > 190 ? 'warn' : 'ok' : 'info', pp.selfBuild.ok ? '직접 시공 가능' : '건설사업자 시공', F.use === 'shop' || F.single ? '200㎡ 이하' : '크기와 상관없이 불가', pp.selfBuild.why + '.', pp.selfBuild.ok ? '업종이 바뀌면 직접 시공이 안 될 수 있으니 가게 쓰임을 먼저 정해.' : '종합건설업 등록증과 실적을 보고 세 곳에서 견적을 받아.', pp.selfBuild.law);
  swap('supervision', GS, '공사감리', 'info', pp.type === '건축신고' ? '의무 아님' : pp.designated ? '허가권자가 지정' : '건축주가 선정', pp.designated ? '착공신고 전 지정 신청' : '건축사 감리', '감리는 도면대로 짓는지 따로 확인하는 일이야. ' + pp.supervision + '.', pp.designated ? '허가가 나면 바로 지정 신청서를 내. 지정된 감리자는 마음대로 못 바꿔.' : '감리와 별개로 덮기 전 사진을 단계마다 남겨.', '건축법 제25조, 시행령 제19조의2, 시행규칙 제19조의3');
  if (pp.designated) add('design-part', GS, '설계자도 공사에 참여', 'info', '참여 계획서·계약서', '착공신고 때 제출', '감리자를 시·군·구가 고르는 건물은, 설계한 건축사도 공사 중에 도면 뜻대로 되는지 봐 줘야 해.', '설계 계약서에 이 일을 넣고 값도 미리 정해.', '건축법 제25조제12항·제13항, 시행령 제19조의2제8항');
  swap('insurance', GS, '산재·고용보험', 'info', n(gross) + '㎡', pp.selfBuild.ok ? '건축주가 가입' : '시공사가 가입', '사람을 한 명이라도 쓰는 공사는 산재보험 대상이야.' + (pp.selfBuild.ok ? '' : ' 건설사에 맡기면 건설사가 신고해.'), pp.selfBuild.ok ? '공사 시작 14일 안에 근로복지공단에 성립신고해.' : '가입 증명원을 계약 때 받아 둬.', '산재보험법 시행령 제2조, 고용보험법 시행령 제2조');
  drop('luxury');

  /* 4. 띄우기 */
  const roads = roadNeeds(s), gaps = edgeGaps(project, d), nb = gaps.filter(g => !roads.some(r => r.edge === g.index)), rd = gaps.filter(g => roads.some(r => r.edge === g.index)).map(g => ({ g, v: g.eave.d - (roads.find(r => r.edge === g.index).retreat || 0) }));
  if (joint) { const a = nb.length ? Math.min(...nb.map(g => g.eave.d)) : Infinity, b = rd.length ? Math.min(...rd.map(r => r.v)) : Infinity, low = a < 500 || b < 1000;
    swap('open-space', '띄우기', '빌라가 비워야 하는 공간', low ? 'fail' : 'info', `이웃 쪽 ${Number.isFinite(a) ? m(a) : '-'}, 길 쪽 ${Number.isFinite(b) ? m(b) : '-'}`, '이웃 0.5~4m, 길 1~4m(조례)', '다세대주택은 길과 이웃 땅에서 더 물러나야 해. 정확한 거리는 시·군·구 건축조례가 이 범위 안에서 정해.', low ? '가장 작은 값보다도 가까워. 집을 더 안쪽으로 옮겨.' : '건축조례의 대지 안의 공지 표에서 다세대주택 칸을 봐.', '건축법 제58조, 시행령 제80조의2, 별표 2');
    if (!/일반상업|중심상업/.test(s.zone)) { const w = windowGap(project, d, F), k = /근린상업|준주거/.test(s.zone) ? 4 : 2; if (w) { const free = w.dist >= 1000, ok = w.h <= w.dist * k; add('light-gap', '띄우기', '창 앞 거리(햇빛)', free ? 'info' : ok ? 'ok' : 'fail', `${w.name} 창에서 ${m(w.dist)}`, `1m 이상이면서 조례 거리 이상, 또는 높이 ${m(w.h)}의 ${k}분의 1`, '빌라는 방 창 앞이 너무 막히면 안 돼. 다세대주택은 이웃 경계까지 1m 이상이고 조례가 정한 거리도 지키면 높이를 따지지 않아.', free ? '건축조례의 일조 조항에서 다세대주택 거리를 확인해.' : ok ? '이웃 경계에서 1m 이상 띄우면 더 편해.' : `그 창이 있는 벽을 경계에서 ${m(1000 - w.dist)} 더 띄워.`, '건축법 제61조, 시행령 제86조제3항'); } }
    if (d.footprintLoops?.length > 1) add('block-gap', '띄우기', '두 동 사이 거리', 'warn', `${d.footprintLoops.length}동`, '창이 보는 쪽은 높이의 0.5배 이상, 창 없는 벽끼리 4m', '같은 땅에 마주 보는 동이 있으면 햇빛이 들게 벌려야 해.', '동 사이를 높이의 절반 이상 띄우고 조례 값을 확인해.', '건축법 시행령 제86조제3항제2호');
    patch('north-sun', { asOf: USES_AS_OF, why: (out.find(r => r.id === 'north-sun')?.why || '') + (/전용주거|일반주거/.test(s.zone) ? ' 공동주택은 북쪽이 도로여도 도로 한가운데까지만 재.' : '') });
  }

  /* 5. 주차와 설비 */
  const lay = parkingLayout(project, d, P.cars), under = lay.under.length, got = under + lay.yard.length, short = P.cars > got;
  swap('parking', '마당과 설비', '주차 자리', !short ? 'ok' : s.roads.length ? 'fail' : 'warn', `${got}대 들어감${under ? `(필로티 ${under}대)` : ''}`, P.cars ? `${P.cars}대 이상` : '의무 없음', P.parts.map(x => `${x.name} ${n(x.n)}대(${x.why})`).join(', ') + `. 둘을 더해 반올림해.${nh && !F.single ? ` ${P.tier} 기준으로 셌어.` : ''} ${P.note}`.replace(/ 둘을 더해 반올림해\./, P.parts.length > 1 ? ' 둘을 더해 반올림해.' : ''), short ? `${P.cars - got}대가 모자라. 1층을 필로티로 넓히거나, 집 수를 줄이거나, 건물을 길에서 더 물려.` : '8대까지는 앞길을 차 돌리는 자리로 쓸 수 있어. 기둥 사이 폭을 꼭 다시 재.', P.law + ', 주차장법 시행규칙 제11조');
  if (P.cars >= 10) add('parking-easy', '마당과 설비', '장애인 주차 칸', 'info', `${P.cars}대`, '10대 이상이면 2~4%(조례)', '주차장이 10대 이상이면 장애인 전용 칸을 따로 둬야 해.', '폭 3.3m, 길이 5m 칸을 입구 가까이에 잡아.', '주차장법 시행령 별표 1');
  { const hp = sum(F.homes, u => (joint ? 2.7 : 2) + (Math.max(2, u.rooms.filter(r => ['bed', 'master', 'study', 'living'].includes(r.type)).length) - 2) * .5), water = hp * .2, pub = /공공|하수도/.test(s.sewer);
    if (!pub) swap('sewer', '마당과 설비', '정화조', s.sewer === '오수처리시설' ? 'info' : water > 2 ? 'fail' : 'warn', `${s.sewer}${nh ? ` · 집만 하루 약 ${n(water, 2)}㎥` : ''}(기준값, 확인 필요)`, '2㎥ 이하 정화조, 초과는 오수처리시설', `하수관이 없으면 건물에서 나온 물을 걸러 내보내야 해. 집마다 사람 수를 더해 세.${ns ? ' 가게 물은 업종마다 달라서 여기 안 넣었어. 식당은 아주 많이 나와.' : ''}`, water > 2 ? '오수처리시설로 바꾸고 묻을 자리를 주차 칸과 겹치지 않게 잡아.' : '가게 업종을 정한 뒤 등록업체에 용량 계산을 맡겨.', '하수도법 제34조, 시행령 제24조', 'known'); }
  if (gross >= 500 && F.strict && F.use !== 'shophouse') add('energy-plan', GS, '에너지절약계획서', 'info', n(gross) + '㎡', '500㎡ 이상이면 제출', '큰 건물은 에너지를 덜 쓰게 설계했다는 계획서를 허가 때 내. 단독주택과 다가구주택은 빠져.', '설계 계약에 이 서류를 넣어. 단열과 창 값은 구조·단열 화면에서 봐.', '녹색건축물 조성 지원법 제14조, 시행령 제10조');
  if (gross >= 500) add('elec-room', '마당과 설비', '전기 설비 자리', 'info', n(gross) + '㎡', '500㎡ 이상이면 공간 확보', '500㎡부터는 전기 회사 설비를 놓을 자리를 땅에 비워 둬야 해.', '설계 때 한전에 계약전력을 알려 주고 자리를 정해.', '건축법 시행령 제87조제6항');
  if (joint) add('tv-net', '마당과 설비', '방송·통신 배선', 'info', `${nh}세대`, '공동주택은 방송 공동수신설비 의무', '빌라는 집마다 텔레비전 신호가 가는 설비를 같이 갖춰야 해.', '통신 배관과 단자함 자리를 계단실에 잡고 정보통신공사업체에 맡겨.', '건축법 시행령 제87조제4항');

  /* 6. 계단·복도 */
  const habit = (f, ok = () => true) => sum(f.rooms.filter(r => HABIT.includes(r.type) && ok(r)), r => r.area), of = unitIndex(F.units), kind = r => of.get(r.id)?.kind, thick = wallThickness(H.system, false);
  const up3 = d.floors.slice(2).map(f => { const homes = F.homes.filter(u => u.floors.includes(f.index)), a = habit(f, r => kind(r) === 'home'), all = habit(f), stairs = f.rooms.filter(r => r.type === 'stairs' && kind(r) !== 'home').length || 1, two = multi && a >= 200 || joint && homes.length > 4 && a >= 300 || all >= 400; return { f, a, all, stairs, two }; }), bad2 = up3.filter(x => x.two && x.stairs < 2), worst2 = up3.length ? up3.reduce((x, y) => y.all > x.all ? y : x) : null;
  if (worst2) { const lim = joint ? '한 층 4집 넘고 방 합계 300㎡, 또는 방 합계 400㎡' : multi ? '3층부터 한 층 방 합계 200㎡' : '3층부터 한 층 방 합계 400㎡'; add('two-stairs', GF, '계단이 두 개 필요한가', bad2.length ? 'fail' : 'ok', `${worst2.f.name} 방 합계 ${n(worst2.all)}㎡, 계단 ${worst2.stairs}개`, lim + ' 이상이면 2개', '불이 나서 한쪽 계단이 막히면 다른 계단으로 나가야 해. 사람이 많이 머무는 층일수록 계단이 두 개 필요해.' + (ns ? ' 학원·독서실·피시방이 들어오면 200㎡부터야(피시방은 300㎡).' : ''), bad2.length ? '그 층의 넓이를 줄이거나 떨어진 곳에 바깥까지 바로 내려가는 계단을 하나 더 둬.' : '방 안 가장 먼 곳에서 계단까지 30m 안이어야 해. 콘크리트 건물은 50m까지.', '건축법 시행령 제34조'); }
  const pub = d.floors.slice(0, -1).flatMap(f => f.rooms.filter(r => r.type === 'stairs' && kind(r) === 'common').map(r => ({ f, r }))); // 공용 계단: 꺾인 계단으로 보고 한 줄 폭을 잰다
  if (pub.length) { const needW = ({ f }) => gross <= 200 ? 0 : sum(d.floors.slice(f.index + 1), habit) >= 200 ? 1200 : 600, v = pub.map(x => { const sh = Math.min(x.r.w, x.r.h) - thick, lo = Math.max(x.r.w, x.r.h) - thick, w = sh >= 1700 ? (sh - 100) / 2 : sh; return { ...x, w, lo, need: needW(x) }; }), b = v.reduce((a, c) => c.w - c.need < a.w - a.need ? c : a), short = b.need && b.w < b.need;
    add('common-stair', GF, '같이 쓰는 계단 폭', !b.need ? 'info' : short ? 'fail' : 'ok', `${b.f.name} 한 줄 약 ${m(b.w)}`, b.need ? m(b.need) + ' 이상' : '200㎡ 넘는 건물만', '여럿이 한꺼번에 내려올 수 있어야 해. 위층 방을 다 더해 200㎡ 이상이면 계단과 참이 1.2m는 돼야 해. 손잡이를 뺀 폭이야.', short ? `계단실 짧은 쪽을 ${m(b.need * 2 + 100 + thick)} 이상으로 넓혀.` : '높이 3m를 넘으면 3m마다 쉬는 참을 두고, 양옆 난간과 손잡이를 달아.', '건축법 시행령 제48조, 건축물방화구조규칙 제15조'); }
  const halls = F.commons.flatMap(u => u.rooms.filter(r => r.type === 'core')).map(r => ({ r, w: Math.min(r.w, r.h) - thick })); if (halls.length) { const b = halls.reduce((a, c) => c.w < a.w ? c : a), must = joint || habit(b.r.f) >= 200; add('common-hall', GF, '같이 쓰는 복도 폭', b.w >= 1200 ? 'ok' : must ? 'fail' : 'warn', `${b.r.f.name} ${m(b.w)}`, '1.2m 이상(양옆에 방이 있으면 공동주택 1.8m, 그 밖 1.5m)', must ? '불이 났을 때 사람이 엇갈려 지나갈 폭이야.' : '이 층은 작아서 의무는 아닐 수 있어. 그래도 이삿짐이 지나가려면 1.2m는 필요해.', b.w < 1200 ? `복도를 ${m(1200 - b.w)} 더 넓혀.` : '신발장, 자전거, 상자를 두면 안 되는 자리야. 문이 열릴 때도 폭이 남는지 봐.', '건축법 시행령 제48조, 건축물방화구조규칙 제15조의2'); }
  patch('stair-high', { group: GF, title: '5층 피난계단', fix: rc ? '내화구조라도 5층 바닥이 200㎡를 넘거나 계단이 트여 있으면 안 돼. 방화문 달린 계단실로 막고 건축사에게 확인받아.' : '계단을 내화 벽과 방화문으로 막고 건축사와 정해.' });
  patch('rail', { group: GF, value: `${floors}층`, why: '사람이 나갈 수 있는 옥상, 2층 이상 테라스, 공용 계단과 복도의 트인 쪽에는 1.2m 난간이 필요해.' });
  patch('low-window', { law: '안전 권장(설계 때 의무 여부 확인 필요)' });

  /* 7. 불 */
  const homeSum = F.homeArea, fireFrame = floors >= 3 && !F.single || floors >= 3 && ns > 0 || (multi || joint) && floors >= 2 && homeSum >= 400;
  add('fire-frame', GF, '불에 견디는 뼈대(내화구조)', fireFrame ? rc ? 'ok' : 'warn' : 'info', `${floors}층, ${H.system}`, '3층 이상, 또는 2층에 집이 있고 집 합계 400㎡ 이상', '기둥·보·바닥·지붕이 불 속에서 정해진 시간을 버텨야 해. 한 가족 집은 빠지지만 다가구, 빌라, 가게는 3층부터 걸려.', !fireFrame ? '지금 크기는 의무가 아니야. 3층으로 올리면 의무가 돼.' : rc ? '콘크리트 두께와 철근 덮는 두께를 구조 도면에서 확인해.' : wood ? '나무 뼈대는 석고보드를 겹쳐 인정받은 구조로만 가능해. 철근콘크리트로 바꾸는 게 쉬워.' : '철골은 내화 뿜칠이나 내화보드로 감싸고 시험성적서를 받아.', '건축법 제50조, 시행령 제56조');
  const skin = floors >= 3 || d.areas.height >= 9000 || pil; swap('fire', GF, '불에 강한 외벽', skin ? 'warn' : 'info', `${floors}층, 높이 ${m(d.areas.height)}${pil ? ', 필로티' : ''}`, '3층 이상, 9m 이상, 1층 필로티 주차장 중 하나', `${skin ? '이 건물은 외벽 마감과 단열재를 불에 잘 안 타는 것(준불연)으로 해야 해. 5층 이하는 한 단계 낮은 재료를 쓰는 예외도 있어.' : '지금 크기는 의무가 아니야.'}${pil ? ' 필로티는 차에서 불이 나면 위로 번져. 천장과 1·2층 외벽은 예외 없이 준불연이야.' : ''}`, skin ? '스티로폼 외단열 대신 준불연 단열재를 넣고 시험성적서를 받아. 이웃 경계 1.5m 안의 창은 방화유리창인지 확인해.' : '그래도 다가구와 빌라는 방 안쪽 마감에 난연 재료를 써야 해.', '건축법 제52조, 시행령 제61조, 건축물방화구조규칙 제24조');
  if (nh + ns > 1) { const walls = d.floors.flatMap(f => f.walls.filter(w => !w.ext && w.rooms[0] && w.rooms[1] && of.get(w.rooms[0]) !== of.get(w.rooms[1]) && [w.rooms[0], w.rooms[1]].every(id => of.get(id)?.kind !== 'common'))), t = walls.length ? Math.min(...walls.map(w => w.thick)) : 0;
    add('party-wall', GF, '집과 집 사이 벽', !walls.length || rc && t >= 150 ? 'ok' : 'warn', walls.length ? `도면 두께 ${n(t / 10)}cm` : '맞닿은 벽 없음', '철근콘크리트 15cm, 벽돌·블록 20cm 이상 또는 인정 구조', '옆집 소리와 불을 막는 벽이야. 위층 바닥까지 빈틈없이 닿아야 해. 콘센트를 등 맞대고 뚫으면 소리가 새.', !walls.length || rc && t >= 150 ? '배관과 콘센트가 이 벽을 뚫지 않게 도면에서 봐.' : rc ? '세대 사이 벽은 15cm 이상 콘크리트 벽으로 정해.' : '차음과 내화를 둘 다 인정받은 벽 구조를 골라 인정서를 받아.', '건축법 제49조, 시행령 제53조, 건축물방화구조규칙 제19조, 주택건설기준규정 제14조'); }
  if (F.homes.some(u => u.floor > 0) && nh > 1) add('floor-noise', GI, '층간소음 막는 바닥', 'info', '위아래로 다른 집', '소음방지 바닥 고시 기준', '위층 발소리가 아래로 덜 가게 하는 바닥이야. 30세대 이상 아파트 단지는 콘크리트 21cm와 49데시벨 이하를 지켜. 작은 다가구·빌라는 국토교통부 고시의 바닥 구조를 따라.', '콘크리트 바닥을 21cm로 잡고 완충재를 벽 옆까지 세워 붙여. 다 짓고는 못 고쳐.', '건축법 제49조, 시행령 제53조, 건축물방화구조규칙 제19조. 고시 두께는 확인 필요', 'known');
  if (gross > 1000) add('compart', GF, '방화구획', 'warn', n(gross) + '㎡', '1,000㎡ 넘으면 층마다 구획', '불이 다른 층으로 번지지 않게 층과 층, 주차장과 건물 사이를 막아야 해.', '계단실 문을 방화문으로 하고 배관 구멍을 내화 채움재로 막아.', '건축법 제49조, 시행령 제46조, 건축물방화구조규칙 제14조');
  else if (nh + ns > 1) add('compart', GF, '방화문', 'info', `현관 ${nh + ns}곳`, '1,000㎡ 넘으면 방화구획 의무', '지금 크기는 층마다 막는 구획이 의무가 아니야. 그래도 집 현관을 방화문으로 하면 계단으로 연기가 늦게 나와.', '공용 계단으로 열리는 현관문은 방화문으로 정해. 늘 닫히게 닫힘 장치를 달아.', '건축법 시행령 제46조');
  const entry = d.floors.slice(1).filter(f => !f.walls.some(w => w.ext && w.openings.some(o => o.kind === 'window' && o.w >= 900 && o.h >= 1000 && (o.sill ?? 900) <= 800)));
  if (floors > 1) add('rescue-window', GF, '소방관이 들어올 창', entry.length ? 'warn' : 'info', entry.length ? `${entry.map(f => f.name).join(', ')}에 맞는 창 없음` : `2~${floors}층에 후보 창 있음`, '층마다 1곳, 유리 폭 0.9m·높이 1m 이상, 창턱 0.8m 이하', '불이 나면 소방관이 밖에서 깨고 들어오는 창이야. 소방차가 올 수 있는 쪽이어야 하고 빨간 역삼각형을 붙여.', entry.length ? '그 층의 길 쪽 창 하나를 폭 1m, 높이 1.2m, 창턱 0.8m 이하로 바꿔.' : '도면에 어느 창인지 표시하고 얇은 유리를 써. 두꺼운 접합유리는 못 깨.', '건축법 제49조, 시행령 제51조제4항, 건축물방화구조규칙 제18조의2');
  const gear = joint ? ['소화기', '주택 전용 간이스프링클러', '서로 연결된 단독경보형 감지기'] : F.strict ? ['소화기'] : ['집마다 소화기', '방마다 단독경보형 감지기']; if (F.strict && gross >= 400) gear.push('비상경보설비'); if (ns && gross >= 600) gear.push('자동화재탐지설비'); if (ns && (F.shopArea >= 1000 || nh && gross >= 1000)) gear.push('간이스프링클러'); if (F.use === 'shophouse') gear.push('집 안 단독경보형 감지기');
  swap('smoke', GF, '소방시설', 'warn', gear.join(', '), joint ? '다세대주택은 크기와 상관없이' : F.strict ? '33㎡부터 소화기, 400㎡부터 경보설비, 가게 섞이면 600㎡부터 자동탐지' : '주택용 소방시설', joint ? '빌라는 물이 자동으로 뿌려지는 간이스프링클러와, 한 집이 울리면 같이 우는 감지기가 의무야.' : F.strict ? '가게가 있으면 소방법이 정한 설비를 갖춰야 해. 노래방, 피시방, 산후조리원 같은 업종은 더 붙어.' : '다가구는 집마다 소화기, 방마다 감지기가 의무야. 개수는 시·도 조례가 정해.', F.strict ? '소방시설 설계와 공사는 등록된 소방업체만 할 수 있어. 허가 도면 그릴 때부터 불러.' : '건전지 10년짜리를 방마다 달아. 세입자가 떼지 않게 계약서에 적어.', '소방시설법 제10조·제12조, 시행령 제10조·제11조, 별표 4');
  if (F.strict && floors >= 3) add('escape', GF, '피난기구(완강기)', 'info', `3~${floors}층`, '3층부터 층마다', '계단이 막혔을 때 창으로 줄을 타고 내려가는 기구야. 1층과 2층은 빠져.', '완강기를 달 창 앞에 가구를 못 놓게 도면에 표시해. 종류와 개수는 화재안전기준으로 정해.', '소방시설법 시행령 별표 4 제3호');
  add('fire-consent', GS, '소방서 동의', pp.fire.k === 'need' ? 'warn' : 'info', { need: '대상', maybe: '소방서에 확인', no: '대상 아님' }[pp.fire.k], '400㎡ 이상, 공동주택, 주차 층 등', pp.fire.why + '.', pp.fire.k === 'no' ? '크기를 늘리면 다시 봐.' : '소방 도면이 늦으면 허가가 통째로 늦어져. 건축사에게 일정을 먼저 받아.', '소방시설법 제6조, 시행령 제7조', F.strict ? 'checked' : 'known');

  /* 8. 구조 */
  swap('structure', GS, '구조안전 확인서', 'info', `${floors}층, ${H.system}`, '착공신고 때 제출', nh ? '집이 들어간 건물은 크기와 상관없이 지진에 버티는지 확인한 서류를 내야 해.' : '2층 이상(나무 3층)이거나 200㎡ 이상이면 지진에 버티는지 확인한 서류를 내야 해.', '구조 계산서에 사람이 많이 모이는 가게의 무게가 들어갔는지 봐.', '건축법 제48조, 시행령 제32조');
  swap('engineer', GS, '구조기술사', pil && floors >= 3 ? 'warn' : 'info', `${floors}층${pil ? ', 1층 필로티' : ''}`, '3층 이상 필로티는 의무', pil && floors >= 3 ? '1층을 기둥으로 비운 3층 이상 건물은 지진에 1층이 먼저 무너지기 쉬워. 그래서 설계와 감리에 건축구조기술사가 꼭 들어와야 해.' : '1층을 기둥만 세워 비우면 3층부터 구조기술사가 의무야. 아니어도 여러 집이 사는 건물은 따로 맡기는 게 안전해.', pil && floors >= 3 ? '설계 계약에 구조기술사 이름과 현장 확인 횟수를 적어. 기초와 기둥·전이보 철근은 사진과 영상으로 남겨.' : '설계 계약에 구조계산을 따로 적어.', '건축법 시행령 제91조의3, 제18조의2');
  const lift = hasLift(project) && liftOf(d); swap('lift-duty', GS, '엘리베이터 의무', floors >= 4 && !lift ? 'info' : 'ok', lift ? '있음' : `${floors}층, 없음`, '6층 이상이면서 2,000㎡ 이상일 때 의무', '이 크기에서는 안 달아도 돼. 그래도 4층부터는 세놓기와 팔기가 어려워져.', lift ? '달기로 했으니 설치검사와 점검은 꼭 받아야 해.' : '나중에 달 자리를 계단 옆에 층마다 같은 곳으로 비워 둬.', '건축법 제64조, 시행령 제89조');
  if (lift) patch('lift-check', { fix: '설치검사 날에 책임보험을 들고, 30일 안에 관리자를 알려. 여러 집이 같이 쓰면 승강기 유지관리업체에 맡겨.', why: '설치가 끝나면 업체가 10일 안에 신고하고, 설치검사에 합격해야 탈 수 있어. 그 뒤 자체점검은 원칙이 월 1회야. 여러 집이나 가게가 쓰는 엘리베이터의 정기검사는 1년마다야. 한 가족 집만 2년이야.' });
  if (ns) { const hit = F.ownShop >= 50; add('easy-access', GI, '휠체어로 들어갈 수 있게', hit ? 'warn' : 'info', `가게 합계 ${n(F.ownShop)}㎡`, '소매점·카페·미용실·음식점은 50㎡ 이상', '업종별로 더한 넓이가 50㎡ 이상이면 휠체어로 들어올 길, 턱 없는 입구, 넓은 문이 의무야. 의원, 학원, 독서실은 넓이와 상관없이 살펴야 해.', '입구 턱을 2cm 아래로 하고 문은 0.9m 이상 열리게 해. 경사로는 완만하게 잡아.', '장애인등편의법 시행령 별표 1. 세부 치수는 시행규칙 확인 필요', hit ? 'checked' : 'known'); }
  if (joint && nh >= 10) add('easy-home', GI, '빌라의 편의시설', 'warn', `${nh}세대`, '10세대 이상', '다세대주택이 10세대부터는 휠체어로 다닐 길과 출입구 같은 편의시설 의무 대상이야.', '주차장에서 현관까지 턱이 없게 설계해.', '장애인등편의법 시행령 별표 1 제3호');
  out.unshift(...top); const order = ['건물 종류', '땅에 집이 되나', '집 크기', '길', '띄우기', '마당과 설비', GF, GI, GS]; const all = [...out, ...more]; out.length = 0; for (const g of [...order, ...new Set(all.map(r => r.group))]) for (const r of all) if (r.group === g && !out.includes(r)) out.push(r);
  return out;
}
