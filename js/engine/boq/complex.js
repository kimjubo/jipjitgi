// 집이 여럿이거나 가게가 있는 건물(duplex·multi·villa·shophouse·shopvilla·shop)의 물량. 단독주택은 여기를 지나지 않는다.
// 집 안 품목은 fit.js 를 "집만 모은 실측값"으로 불러 세대 수를 곱하고, 가게·공용·필로티·소방은 여기서 더한다. 단가는 전부 추정 대표값.
import { unionRects } from '../../core/model.js';
import { unitsOf, pilotiOf } from '../../core/units.js';
import { useId, isComplex } from '../../data/uses.js';
import { num } from '../boq.js';
import { parkingFor, permitPath } from '../rules.js';
import { members } from '../structure.js';
import { partyWall } from '../structure/complex.js';
import { outFloor } from '../energy.js';
import { liftOf, LIFT } from '../lift.js';
import { heatModel } from '../../drawings/sys/pipe.js';
const sum = (a, f) => a.reduce((s, v) => s + f(v), 0), EDGE = /^(현관문|유리문)$/, hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
const memo = new WeakMap();
/** 세대 요약. 단독주택이면 null → {use, homes, shops, commons, nh, ns, homeArea, shopArea, commonArea, piloti, party, parking, kw, persons, strict(소방법의 특정소방대상물로 본 것), joint(공동주택)} */
export function complexOf(project, d) {
  if (!isComplex(project)) return null; const use = useId(project), c = memo.get(d); if (c?.use === use && c.from === project) return c;
  const units = unitsOf(d), of = k => units.filter(u => u.kind === k), homes = of('home'), shops = of('shop'), commons = of('common'), area = l => sum(l, u => u.area), lift = liftOf(d);
  const owner = new Map(units.flatMap(u => u.rooms.map(r => [r.f.index + ':' + r.id, u])));
  // 세대 사이 벽: 양쪽이 서로 다른 집·가게·공용인 안벽
  const isParty = partyWall(project, d), party = sum(d.floors, f => sum(f.walls, w => !isParty(w, f.index) ? 0 : (w.len * f.height - sum(w.openings, o => o.w * o.h)) / 1e6));
  const flights = l => sum(l, u => u.rooms.filter(r => r.type === 'stairs' && u.rooms.some(q => q.type === 'stairs' && q.f.index === r.f.index + 1 && hit(r, q))).length);
  const shopKw = u => Math.max(5, Math.ceil(u.area * .1)), electric = /전기|히트펌프|지열/.test(project.house.finishes.heating || '');
  const park = parkingFor(project, d), v = { use, from: project, units, homes, shops, commons, owner, nh: homes.length, ns: shops.length, homeArea: area(homes), shopArea: area(shops), commonArea: area(commons), party, flights: { home: flights(homes), common: flights(commons) }, piloti: pilotiOf(d, unionRects),
    parking: park.cars, parkWhy: park.parts.map(q => `${q.name} ${num(q.n)}대`).join('+'), kw: homes.length * (electric ? 10 : 5) + sum(shops, shopKw) + (commons.length ? 3 : 0) + (lift ? LIFT.kw : 0), shopKw,
    persons: sum(homes, u => Math.max(2, u.beds + 1)) + Math.ceil(area(shops) / 10), joint: /villa$/.test(use), self: permitPath(project, d).selfBuild.ok, // 직접 지어도 되나
    strict: !['duplex', 'multi'].includes(use) };
  memo.set(d, v); return v;
}

/** 전체 실측값 m 을 이 건물에 맞게 고치고, 집만 모은 실측값 m.home 을 붙인다(boq.js measure 끝에서 부름) */
export function splitMeasure(m) {
  const x = m.cx = complexOf(m.project, m.d); if (!x) return m;
  const kind = (fi, id) => x.owner.get(fi + ':' + id)?.kind, inHome = r => kind(r.fi, r.id) === 'home', edge = o => !o.ext && EDGE.test(o.style || '');
  m.unitDoors = m.opens.filter(edge); m.locks = x.nh; m.persons = x.persons; m.scafP = Math.max(m.P, ...m.floors.map(f => sum(f.walls.filter(w => w.ext), w => w.len) / 1000));
  m.stairs = x.flights.home + x.flights.common; m.q = { ...m.q, intWallNet: Math.max(0, m.q.intWallNet - x.party) };
  const rooms = m.rooms.filter(inHome), by = (...t) => rooms.filter(r => t.includes(r.type)), baths = by('bath'), wets = by('bath', 'utility', 'boiler'), net = l => sum(l, r => r.net), touch = o => o.rooms.some(id => id && kind(o.fi, id) === 'home');
  const kit = x.homes.map(u => { const k = rooms.find(r => r.type === 'kitchen' && u.rooms.some(q => q.id === r.id && q.f.index === r.fi)); return k ? Math.min(3.6, Math.max(k.nw, k.nh)) : 2.4; }); // 주방 방이 없는 집은 싱크 2.4m로 본다
  const up = rooms.filter(r => r.fi > 0 && !['stairs', 'lift'].includes(r.type)); let loops = [];
  if (x.nh) loops = heatModel(m.project, m.d).flatMap(h => h.loops.map(l => ({ ...l, fi: h.floor.index, u: x.owner.get(h.floor.index + ':' + l.room.id) }))).filter(l => l.u?.kind === 'home');
  m.home = { ...m, units: x.nh, rooms, by, baths, wets, gross: x.homeArea, floors: m.floors.map(f => ({ ...f, walls: f.walls.filter(w => w.rooms.some(id => id && kind(f.index, id) === 'home')) })),
    q: { ...m.q, intWallFace: sum(rooms, r => r.wall) }, opens: m.opens.filter(touch), windows: m.windows.filter(touch), inDoors: m.opens.filter(o => o.kind === 'door' && !o.ext && !edge(o)), upper: up.length ? m.upper : [], upperArea: net(up),
    dryFloor: net(rooms.filter(r => !wets.includes(r) && !['entry', 'stairs', 'lift'].includes(r.type))), heatFloor: net(rooms.filter(r => !['stairs', 'lift', 'boiler', 'storage', 'entry'].includes(r.type))), ceil: net(rooms.filter(r => r.type !== 'lift')), bathWall: sum(baths, r => r.wall),
    kitchens: kit, riser: sum(x.homes, u => 4 + 3.2 * u.floor), loops, perUnit: x.homes.flatMap(u => u.floors.map(i => loops.filter(l => l.u === u && l.fi === i).length)).filter(Boolean) };
  return m;
}

const ASK = ' 확인 필요.';
export function complexItems(m, add) {
  const x = m.cx; if (!x) return; const { nh, ns, piloti: P } = x, rc = m.rc, M = m.parts ||= members(m.project, m.d), EW = '전기자재상', FW = '소방시설업체', inKind = k => m.rooms.filter(r => x.owner.get(r.fi + ':' + r.id)?.kind === k);
  const core = inKind('common'), shop = inKind('shop'), net = l => sum(l, r => r.net), who = [nh && `집 ${nh}채`, ns && `가게 ${ns}칸`].filter(Boolean).join('+');
  /* 골조: 세대 사이 벽, 큰 방 보, 필로티 */
  add('cx-party', 'frame', '세대 사이', '세대 경계벽', rc ? '철근콘크리트 200mm, 거푸집·철근 포함' : m.brick ? '시멘트벽돌 1.0B+양면 미장' : '이중 스터드+흡음재+석고 양면 2겹', '㎡', x.party, rc ? { waste: 2, price: 62000, labor: 105000, where: '레미콘사', lead: 5, tip: '옆집 소리를 막는 벽. 콘센트를 벽 양쪽 같은 자리에 두면 소리가 샌다. 두께 기준은 건축사에게 확인.', f: `집·가게·공용 사이 벽 ${num(x.party)}㎡(문 뺌). 칸막이 블록 물량에서는 뺐다` } : { waste: 5, price: 46000, labor: 52000, where: m.brick ? '건재상' : '목자재상', lead: 5, tip: '내화·차음 성능이 인정된 구조로. 시험성적서를 받아.', f: `집·가게·공용 사이 벽 ${num(x.party)}㎡(문 뺌)` });
  const B = M.beams || []; add('cx-beam', 'frame', '보', '넓은 방 가로보', `폭 300×높이 ${B.length ? Math.max(...B.map(b => b.h)) : 0} 이하, 철근콘크리트`, '㎥', sum(B, b => b.vol), { waste: 2, price: 330000, labor: 420000, where: '레미콘사', lead: 5, tip: '기둥 없는 넓은 방은 보가 바닥판을 나눠 받쳐. 크기는 구조계산이 정해.', f: `구조 화면에서 판이 너무 넓은 방 ${B.length}곳, 보 ${sum(B, b => b.n)}줄` });
  if (P.area > .5) { const C = M.piloti, H = m.floors[0].height / 1000, c = (C?.size || 500) / 1000, n = P.posts.length, V = n * c * c * H, foot = (C?.foot || 2200) / 1000;
    add('cx-pilfound', 'foundation', '필로티', '필로티 기둥 밑 기초', `${num(foot, 1)}×${num(foot, 1)}×0.6m, 철근 포함`, '㎥', n * foot * foot * .6, { waste: 2, price: 230000, labor: 250000, where: '레미콘사', lead: 5, tip: '건물 무게가 기둥 한 점으로 모여. 지반조사 뒤 구조기술사가 크기를 정해.', f: `기둥 ${n}개×${num(foot, 1)}²×0.6m 어림` });
    add('cx-pilcol', 'frame', '필로티', '필로티 기둥', `${num(c * 1000, 0)}×${num(c * 1000, 0)} 철근콘크리트`, '㎥', V, { waste: 3, price: 350000, labor: 480000, where: '레미콘사', lead: 5, tip: '띠철근 간격이 생명줄이야. 콘크리트 붓기 전에 사진과 영상을 남겨.', f: `기둥 ${n}개×${num(c, 2)}²×높이 ${num(H, 2)}m=${num(V)}㎥` });
    add('cx-pilbeam', 'frame', '필로티', '필로티 위 받침보(전이보)', '윗집 벽 무게를 기둥으로 넘기는 보', '㎡', P.area, { price: 78000, labor: 90000, where: '레미콘사', lead: 5, tip: '윗층 벽과 기둥 줄이 안 맞을수록 두꺼워져. 구조계산 필수.', f: `필로티 ${num(P.area)}㎡×콘크리트 0.35㎥/㎡ 어림` });
    const O = outFloor(m.project); add('cx-pilins', 'insul', '필로티', '필로티 천장 단열재', `준불연 단열재 ${O.t}T(열전도율 0.022 이하)`, '㎡', P.area, { waste: 8, price: O.t * 210, labor: 16000, where: '단열재상', lead: 7, tip: '윗집 바닥이 바깥 공기에 닿는 자리. 불에 잘 안 타는 등급이 맞는지 시험성적서로 확인.', f: `필로티 ${num(P.area)}㎡, 단열 화면의 뜬 바닥 두께` });
    add('cx-pilceil', 'exterior', '필로티', '필로티 천장 마감', '금속 천장재, 경량철골 바탕', '㎡', P.area, { waste: 5, price: 34000, labor: 32000, where: '금속공사업체', lead: 10, tip: '배관 점검구를 꼭 내. 불에 안 타는 마감으로.', f: `필로티 ${num(P.area)}㎡` });
    add('cx-pilfin', 'exterior', '필로티', '기둥 마감·차 충돌 보호대', '석재 뿜칠+모서리 보호', '개', n, { price: 260000, labor: 180000, where: '외장재상', lead: 7, f: `기둥 ${n}개` });
    add('cx-pillight', 'mep', '필로티', '주차장 조명', 'LED 방수, 움직임 센서', '개', Math.ceil(P.area / 15), { price: 62000, labor: 38000, where: EW, lead: 4, f: `필로티 ${num(P.area)}㎡÷15㎡` }); }
  /* 전기·수도 들어오는 곳 */
  const meters = nh + ns + (x.commons.length ? 1 : 0); add('cx-service', 'mep', '계량·인입', '한전 인입·간선', `합계 ${x.kw}kW 가정, 불입금·검사 별도`, '식', 1, { price: 650000 + 45000 * x.kw, labor: 550000 + 25000 * x.kw, where: '전기공사업체', lead: 30, tip: '면허업체만 가능. 용량이 크면 변압기 자리나 삼상 인입을 한전이 요구할 수 있어.', f: `집 5~10kW, 가게 1㎡에 0.1kW(최소 5kW), 공용·엘리베이터 포함 어림 ${x.kw}kW` });
  add('cx-meter', 'mep', '계량·인입', '전기 계량기함', '집·가게·공용 따로', '개', meters, { price: 120000, labor: 90000, where: EW, lead: 7, f: `${who}${x.commons.length ? '+공용 1' : ''}` });
  add('cx-water', 'mep', '계량·인입', '수도 계량기', '집·가게마다 따로, 동파 방지함', '개', nh + ns, { price: 85000, labor: 75000, where: '배관자재상', lead: 7, tip: '수도사업소가 세대별 계량을 받아 주는지 먼저 물어봐.', f: who });
  add('cx-intercom', 'mep', '통신', '인터폰', '집 안 화면, 공동현관 연동', '대', nh, { price: 170000, labor: 90000, where: EW, lead: 5, f: `집 ${nh}채에 하나씩` });
  add('cx-unitdoor', 'window', '문', '집 현관문(방화문)', '단열·방화 성능 문틀 포함', '개', m.unitDoors.filter(o => o.style === '현관문').length, { price: 620000, labor: 160000, where: '창호대리점', lead: 21, tip: '공용 복도 쪽 현관문은 불과 연기를 막는 방화문이 필요해. 도어록 구멍을 미리 뚫어 주문.', f: '공용 복도와 집 사이 현관문' });
  add('cx-unitglass', 'window', '문', '안쪽 가게 유리문', '강화유리 10T, 바닥 힌지', '개', m.unitDoors.filter(o => o.style === '유리문').length, { price: 950000, labor: 250000, where: '창호대리점', lead: 14, f: '공용 복도와 가게 사이 유리문' });
  /* 가게 */
  if (ns) { const ac = sum(x.shops, u => Math.max(1, Math.ceil(u.area / 45))), wc = m.rooms.filter(r => r.type === 'bath' && x.owner.get(r.fi + ':' + r.id)?.kind !== 'home'), dry = shop.filter(r => !['bath', 'stairs', 'lift'].includes(r.type)), G = '가게', A = net(dry), W = sum(dry, r => r.wall);
    add('cx-shoppanel', 'mep', G, '가게 분전반', '칸마다, 냉난방기·간판 회로 포함', '면', ns, { price: 480000, labor: 420000, where: EW, lead: 7, tip: '음식점은 전기를 두세 배 써. 업종을 알면 용량부터 고쳐.', f: `가게 ${ns}칸` });
    add('cx-shopwire', 'mep', G, '가게 배선·조명·콘센트', '노출 레일등, 바닥·벽 콘센트', '㎡', A, { price: 14000, labor: 22000, where: EW, lead: 5, f: `가게 안목 바닥 ${num(A)}㎡` });
    add('cx-shopsign', 'mep', G, '간판 전원', '전용 차단기, 타이머, 방수 박스', '곳', ns, { price: 180000, labor: 170000, where: EW, lead: 4, tip: '간판 크기와 자리는 시·군 조례를 따로 봐.', f: `가게 ${ns}칸` });
    add('cx-shopac', 'mep', G, '가게 냉난방기', '천장형, 실외기·배관 포함', '대', ac, { price: 2700000, labor: 700000, where: '냉난방설비업체', lead: 14, tip: '가게는 온돌 대신 냉난방기로 데워. 실외기 자리와 소음 방향을 정해.', f: `칸마다 45㎡에 1대=${ac}대` });
    add('cx-shopwater', 'mep', G, '가게 급수·배수 끌어 두기', '싱크 자리까지, 마개 막음', '곳', ns, { price: 350000, labor: 450000, where: '배관자재상', lead: 3, tip: '음식점이면 기름 거르는 통(그리스트랩)이 더 필요해.', f: `가게 ${ns}칸` });
    add('cx-shopwc', 'finish', G, '가게·공용 화장실', '변기·세면대·타일·방수·환풍기 한 벌', '곳', wc.length, { price: 1900000, labor: 1700000, where: '위생도기상', lead: 7, f: `집 밖 화장실 ${wc.length}곳` });
    add('cx-shopfloor', 'finish', G, '가게 바닥', '고름 몰탈+포세린 타일, 온수관 없음', '㎡', A, { waste: 6, price: 38000, labor: 42000, where: '타일상', lead: 5, tip: '세 들어올 사람이 다시 깔 수도 있어. 어디까지 해 줄지 먼저 정해.', f: `가게 안목 바닥 ${num(A)}㎡` });
    add('cx-shopceil', 'finish', G, '가게 천장', '석고텍스+경량 바탕', '㎡', A, { waste: 5, price: 18000, labor: 22000, where: '건재상', lead: 4, f: `가게 ${num(A)}㎡` });
    add('cx-shopwall', 'finish', G, '가게 벽 칠', '바탕 퍼티+수성 2회', '㎡', W, { waste: 3, price: 7000, labor: 19000, where: '페인트상', lead: 2, f: `가게 벽 ${num(W)}㎡(문·창 뺌)` }); }
  /* 공용 */
  if (core.length) { const G = '공용', flat = core.filter(r => !['stairs', 'lift', 'bath'].includes(r.type)), all = core.filter(r => r.type !== 'lift' && r.type !== 'bath'), A = net(flat), W = sum(all, r => r.wall) + net(all), st = x.flights.common;
    add('cx-corefloor', 'finish', G, '공용 바닥', '미끄럼 막는 석재·포세린, 온돌 없음', '㎡', A, { waste: 8, price: 42000, labor: 45000, where: '타일상', lead: 7, f: `공용 현관·복도 ${num(A)}㎡` });
    add('cx-corewall', 'finish', G, '공용 벽·천장', '미장 바탕+수성 도장', '㎡', W, { waste: 3, price: 9000, labor: 24000, where: '페인트상', lead: 3, tip: '대피하는 길이라 불에 잘 안 타는 재료만.', f: `공용 벽·천장 ${num(W)}㎡` });
    add('cx-stairfin', 'finish', G, '공용 계단 마감', '디딤판 석재, 논슬립', '세트', st, { price: 1100000, labor: 900000, where: '석재상', lead: 10, tip: '계단 폭은 마감과 난간을 뺀 안쪽 치수로 재.', f: `공용 계단 ${st}개 층` });
    add('cx-stairrail', 'finish', G, '공용 계단 난간', '스테인리스·철제, 살 간격 10cm 이하', '세트', st, { price: 950000, labor: 380000, where: '금속공사업체', lead: 14, f: `공용 계단 ${st}개 층` });
    add('cx-corelight', 'mep', G, '공용 조명', '센서등, 비상 배터리형 일부', '개', all.length * 2, { price: 42000, labor: 24000, where: EW, lead: 4, f: `공용 공간 ${all.length}곳×2` });
    add('cx-corepanel', 'mep', G, '공용 분전반', '계단등·펌프·엘리베이터용', '면', 1, { price: 420000, labor: 380000, where: EW, lead: 7 , f: '공용 전기 따로 1면' });
    if (nh) add('cx-lobby', 'window', G, '공동현관 로비폰·잠금', '번호키, 인터폰 연동', '곳', x.commons.filter(u => u.outside).length || 1, { price: 1700000, labor: 700000, where: EW, lead: 14, f: '공동현관마다 1벌' });
    add('cx-firedoor', 'window', G, '계단·옥상 방화문', '60분급, 자동 닫힘', '개', m.n >= 5 ? m.n : 1, { price: 480000, labor: 170000, where: '문짝공장', lead: 14, tip: '어느 문이 방화문이어야 하는지는 층수와 면적으로 갈려. 건축사에게 확인.', f: m.n >= 5 ? `5층 이상으로 봐서 층마다 1개` : '옥상·기계실 쪽 1개 가정' });
    add('cx-cctv', 'mep', G, 'CCTV', '공동현관·주차장 4대, 저장장치', '식', 1, { price: 750000, labor: 450000, where: EW, lead: 5, f: '4대 가정' }); }
  add('cx-mailbox', 'finish', '공용', '우편함·호수판', '집·가게마다', '개', nh + ns, { price: 45000, labor: 10000, where: '온라인', lead: 7, f: who });
  /* 소방 */
  const F = '소방'; add('cx-fireext', 'finish', F, '소화기', 'ABC 3.3kg', '개', nh + ns + m.n, { price: 32000, where: '온라인', lead: 3, f: `${who}+층마다 1개` });
  if (x.strict) { const A = x.shopArea + x.commonArea, high = u => u.floor >= 2;
    add('cx-firealarm', 'mep', F, '화재 경보 설비', '감지기·발신기·경종·배선', '㎡', A, { price: 8000, labor: 10000, where: FW, lead: 10, tip: '등록된 소방시설업체만 할 수 있어. 필요한 설비는 면적·층수·업종으로 정해져. 소방서에' + ASK, f: `가게·공용 ${num(A)}㎡ 어림` });
    add('cx-exitlight', 'mep', F, '피난구 유도등', 'LED, 비상 배터리', '개', ns + (core.length ? m.n : 0), { price: 48000, labor: 35000, where: FW, lead: 5, f: `가게 ${ns}칸${core.length ? `+공용 ${m.n}개 층` : ''}` });
    add('cx-descent', 'finish', F, '완강기(줄 타고 내려오는 기구)', '3층 이상 집·가게마다, 고정쇠 포함', '개', [...x.homes, ...x.shops].filter(high).length, { price: 150000, labor: 90000, where: FW, lead: 5, tip: '대상과 개수는 소방서에' + ASK, f: '3층 이상에 있는 집·가게 수' });
    if (x.joint) add('cx-sprink', 'mep', F, '주택용 간이스프링클러', '수도 직결 또는 펌프, 배관·헤드', '㎡', x.homeArea, { price: 16000, labor: 20000, where: FW, lead: 14, tip: '다세대주택은 새 기준에서 대상일 수 있어. 방식과 물탱크 여부는 소방서에' + ASK, f: `집 바닥 ${num(x.homeArea)}㎡ 어림` }); }
  add('cx-parkline', 'civil', '주차', '주차선·바퀴 멈춤턱', '도색+고무 턱', '칸', x.parking, { price: 35000, labor: 25000, where: '토목업체', lead: 4, tip: '법규 화면과 같은 대수야. 지자체 주차 조례가 더 많이 두라고 할 수 있어.', f: `${x.parkWhy}=${x.parking}칸` });
  const rest = Math.max(0, m.gross - x.homeArea); add('cx-clean', 'finish', '마무리', '가게·공용 준공 청소', '전문업체', '㎡', rest, { per: 3.3, ou: '평', price: 14000, where: '청소업체', lead: 5, f: `집 뺀 바닥 ${num(rest)}㎡` });
}
