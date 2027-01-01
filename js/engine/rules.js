// 법규 자동 검토. 순수 함수(DOM 금지). 확인일 2026-12-30.
// 확인 방법: 주요 조문은 국가법령정보센터 현행 전문과 대조했다. 시·군 조례와 일부 하위 고시는 대조하지 않았다.
// src: 'checked'=숫자까지 대조함, 'known'=실무 지식 기준이라 원문 확인 필요.
import { ROOM_TYPES, unionRects, wallThickness } from '../core/model.js';
import { URBAN, roadExempt, roadNeeds, effectiveSite, edgeGaps, houseInside, sunCheck, parkingSpots, selfCrossing, ptSeg } from './sitegeo.js';
import { floorCap } from '../site/capacity.js';
import { LIFT, hasLift, liftOf } from './lift.js';
import { isComplex } from '../data/uses.js';
import { usePermit, useRules } from './uses-rules.js';
export { parkingFor, parkingLayout } from './uses-rules.js';

export const RULES_AS_OF = '2026-12-30';
const Z = (bcr, farMin, far, house, note) => ({ bcr, farMin, far, house, note });
/** 국토계획법 시행령 84·85조 상한. farMin~far=시행령이 준 용적률 범위, 실제 값은 시·군 조례. house: ok 가능 | cond 조건부 | no 원칙 불가 */
export const ZONES = {
  '제1종전용주거지역': Z(50, 50, 100, 'ok', '단독주택 위주의 조용한 동네. 높이·층수 조례가 빡빡해'),
  '제2종전용주거지역': Z(50, 50, 150, 'ok', '공동주택도 섞이는 조용한 동네'),
  '제1종일반주거지역': Z(60, 100, 200, 'ok', '4층 이하 저층 주택가'),
  '제2종일반주거지역': Z(60, 100, 250, 'ok', '중층 주택가. 단독주택도 돼'),
  '제3종일반주거지역': Z(50, 100, 300, 'ok', '중고층 주택가. 옆에 높은 건물이 들어설 수 있어'),
  '준주거지역': Z(70, 200, 500, 'ok', '주거에 상가가 섞인 곳. 정북 일조 제한은 없어'),
  '중심상업지역': Z(90, 200, 1500, 'cond', '도심 상업지. 단독주택은 조례 확인'),
  '일반상업지역': Z(80, 200, 1300, 'cond', '상업지. 단독주택은 조례 확인'),
  '근린상업지역': Z(70, 200, 900, 'cond', '동네 상업지. 단독주택은 조례 확인'),
  '유통상업지역': Z(80, 200, 1100, 'no', '물류·도매용 땅. 집은 원칙적으로 안 돼'),
  '전용공업지역': Z(70, 150, 300, 'no', '공장 전용. 집은 원칙적으로 안 돼'),
  '일반공업지역': Z(70, 150, 350, 'cond', '공장 위주. 단독주택은 조례 확인'),
  '준공업지역': Z(70, 150, 400, 'cond', '공장과 주거가 섞인 곳. 조례 확인'),
  '보전녹지지역': Z(20, 50, 80, 'cond', '숲·녹지 보전. 단독주택은 조례가 허용해야 돼'),
  '생산녹지지역': Z(20, 50, 100, 'ok', '도시 안 농지. 땅의 5분의 1만 덮을 수 있어'),
  '자연녹지지역': Z(20, 50, 100, 'ok', '도시 외곽 녹지. 땅의 5분의 1만 덮을 수 있어'),
  '보전관리지역': Z(20, 50, 80, 'ok', '자연 보전에 가까운 시골 땅'),
  '생산관리지역': Z(20, 50, 80, 'ok', '농업·임업에 가까운 시골 땅'),
  '계획관리지역': Z(40, 50, 100, 'ok', '시골 땅 중 집짓기 조건이 좋은 편'),
  '농림지역': Z(20, 50, 80, 'cond', '농업진흥구역·보전산지는 일반인 주택이 막혀. 그 밖은 부지 1,000㎡ 미만 단독주택 가능(2025년 개정)'),
  '자연환경보전지역': Z(20, 50, 80, 'cond', '농어가주택 위주. 일반 주택은 조례 확인')
};
const zoneOf = s => ZONES[s.zone] || Z(20, 50, 80, 'cond', '용도지역을 모를 땐 가장 빡빡한 값으로 봐');
const SOLAR = /전용주거|일반주거/, FARM = ['전', '답', '과수원'];
const n = (v, k = 1) => Number(v.toFixed(k)).toLocaleString('ko-KR'), m = mm => n(mm / 1000, 2) + 'm', floor2 = mm => m(Math.floor(mm / 10) * 10);

/** 적용할 건폐율·용적률. 조례값(site.ordBcr/ordFar)을 넣었으면 그 값을 쓴다 */
export function limits(site) {
  const z = zoneOf(site), village = site.district === '자연취락지구', cap = village ? Math.max(60, z.bcr) : z.bcr;
  return { bcr: site.ordBcr > 0 ? Math.min(site.ordBcr, cap) : cap, far: site.ordFar > 0 ? Math.min(site.ordFar, z.far) : z.far, byOrd: { bcr: site.ordBcr > 0, far: site.ordFar > 0 }, cap, farCap: z.far, farMin: z.farMin };
}
/** 처마가 벽 중심선에서 1m 넘게 나오면 넘은 만큼 건축면적에 넣는다 */
export function coverageArea(d) {
  const rs = d.footprint.slice();
  d.roofs.forEach(r => { const g = r.overhang - 1000; if (g > 0) r.rects.forEach(q => rs.push({ x: q.x - g, y: q.y - g, w: q.w + 2 * g, h: q.h + 2 * g })); });
  return unionRects(rs).reduce((s, r) => s + r.w * r.h, 0) / 1e6;
}
/** 부설주차장 대수(다가구 제외 단독주택). 소수는 0.5 이상이면 1대. 다른 종류는 parkingFor(project, d) */
export const parkingNeed = area => area <= 50 ? 0 : area <= 150 ? 1 : 1 + Math.round((area - 150) / 100);
/** 농지보전부담금 어림. 공시지가(site.publicPrice)를 모르면 null */
export function farmLevy(site, area) {
  if (!FARM.includes(site.landCategory) || !(site.publicPrice > 0)) return null;
  const rate = site.farmPromo ? .3 : .2, unit = Math.min(50000, site.publicPrice * rate); return { unit, rate, total: unit * area };
}

/* ---------- 인허가 경로 ---------- */
export function permitPath(project, d) {
  const s = project.site, A = d.areas, g = A.gross, fl = A.floors, rural = /관리지역|농림지역|자연환경보전지역/.test(s.zone), blocked = s.district === '지구단위계획구역' || !!s.disaster;
  const small = g <= 100, ruralOk = rural && g < 200 && fl < 3 && !blocked, isReport = small || ruralOk, reasons = [];
  if (small) reasons.push(`연면적 ${n(g)}㎡. 100㎡ 이하라 신고로 돼`);
  if (ruralOk) reasons.push(`${s.zone}에서 200㎡ 미만, 3층 미만이라 신고로 돼`);
  if (!isReport) {
    if (rural && blocked) reasons.push('시골 땅 특례는 지구단위계획구역·재해취약지역에서 못 써');
    if (rural && g >= 200) reasons.push(`연면적 ${n(g)}㎡. 시골 땅 특례는 200㎡ 미만까지`);
    if (rural && fl >= 3) reasons.push(`${fl}층. 시골 땅 특례는 2층까지`);
    if (!rural) reasons.push(`${s.zone}은 연면적 100㎡ 초과면 허가. 지금 ${n(g)}㎡`);
    if (g > 100 && !rural) reasons.push(`${n(g - 100)}㎡ 줄이면 신고로 바뀌어`);
  }
  const type = isReport ? '건축신고' : '건축허가', ok = g <= 200;
  const selfBuild = { ok, why: ok ? `연면적 ${n(g)}㎡. 200㎡ 이하 단독주택이라 건축주가 직접 지어도 돼. 대신 건축분야 건설기술인 1명을 현장관리인으로 둬야 해` : `연면적 ${n(g)}㎡. 200㎡를 넘으면 건설사업자에게 맡겨야 해. 어기면 3년 이하 징역 또는 3천만원 이하 벌금`, law: '건설산업기본법 제41조, 건축법 제24조' };
  const supervision = isReport ? '신고 대상이라 건축사 공사감리는 의무가 아니야. 초보 직영이면 기초·골조 때만이라도 건축사 점검을 따로 맡기는 게 안전해'
    : '허가 대상이라 건축사 공사감리가 필요해. 허가권자가 감리자를 골라 주는 제도에서 한 가족용 단독주택은 빠져 있어서 건축주가 정해. 착공 전에 건축과에 한 번 확인해';
  const also = [];
  if (FARM.includes(s.landCategory)) also.push('농지전용'); if (s.landCategory === '임야') also.push('산지전용'); if (s.landCategory !== '대' || s.slopePct > 10) also.push('개발행위(땅 모양 바꾸기)');
  const steps = [
    { id: 'land', name: '땅 서류 떼기', who: '건축주', time: '1일', desc: '토지이용계획, 토지대장, 지적도, 등기사항증명서' },
    { id: 'survey', name: '경계측량', who: '한국국토정보공사', time: '신청 후 일정 확인', desc: '말뚝 위치가 실제 경계. 울타리나 논둑을 믿지 마' },
    { id: 'design', name: '설계도서 작성', who: '건축사', time: '계약에 따라 다름', desc: '이 앱 도면을 넘기고 건축사가 법규·구조를 확인해 완성' },
    ...(also.length ? [{ id: 'land-permit', name: also.join(' · '), who: '건축사·토목측량업체', time: '시·군 협의', desc: `${type} 때 한꺼번에 처리(의제) 신청 가능. 도면이 따로 필요해` }] : []),
    { id: 'permit', name: type, who: '건축사가 세움터로 접수', time: isReport ? '법정 5일, 다른 부서 협의가 있으면 20일' : '시·군마다 달라. 확인 필요', desc: isReport ? '신고 후 1년 안에 착공. 못 하면 효력이 사라져' : '허가 후 2년 안에 착공. 못 하면 허가가 취소돼. 까닭이 있으면 1년 연장 신청' },
    ...(isReport ? [] : [{ id: 'supervisor', name: '감리자 정하기', who: '건축주·건축사', time: '착공 전', desc: '설계한 건축사와 따로 둬야 하는지도 확인' }]),
    { id: 'start', name: '착공신고', who: '건축주', time: '공사 시작 전', desc: `구조안전 확인서류, ${ok ? '현장관리인 지정, ' : '시공사 계약서, '}산재보험 성립신고` },
    { id: 'inspect', name: '공사와 단계 점검', who: ok ? '건축주·현장관리인' : '시공사·감리자', time: '공사 기간', desc: '철근, 단열, 방수는 덮기 전에 사진. 덮으면 확인 못 해' },
    { id: 'approval', name: '사용승인', who: '건축주·건축사', time: '시·군 검사 일정 확인', desc: '이게 나와야 들어가 살 수 있어. 정화조·전기·가스 검사 증명을 같이 내' },
    { id: 'tax', name: '취득세와 보존등기', who: '건축주', time: '취득세는 60일 안', desc: '취득세를 내고 소유권 보존등기까지 해야 끝' }
  ];
  const path = { type, reasons, needArchitect: true, architectNote: '신고든 허가든 새로 짓는 집의 설계는 건축사가 해야 해. 정부가 공고한 표준설계도서를 그대로 쓰는 경우는 예외', supervision, selfBuild, also, steps, law: '건축법 제11조·제14조·제23조·제25조' };
  return isComplex(project) ? usePermit(project, d, path) : path;
}

/* ---------- 규칙 판정 ---------- */
export function checkRules(project, d) {
  const s = project.site, H = project.house, A = d.areas, out = [], z = zoneOf(s), L = limits(s), pp = permitPath(project, d), has = d.footprint.length > 0;
  const add = (id, group, title, status, value, limit, why, fix, law, src = 'checked') => out.push({ id, group, title, status, value: String(value), limit: String(limit), why, fix, law, src, asOf: RULES_AS_OF });
  const urban = URBAN.test(s.zone), exempt = roadExempt(s), roads = roadNeeds(s), siteNet = effectiveSite(s), cut = A.site - siteNet, face = { N: '북쪽', S: '남쪽', E: '동쪽', W: '서쪽' };
  const edgeName = i => `${face[d.edges[i]?.face] || ''} 변`, gaps = has ? edgeGaps(project, d) : [];

  /* 땅 */
  let G = '땅에 집이 되나';
  if (selfCrossing(s.poly)) add('site-shape', G, '대지 모양', 'fail', '선이 꼬임', '꼬이지 않은 모양', '경계선이 서로 엇갈려서 면적이 틀리게 나와.', '꼭짓점을 끌어 선을 풀어.', '측량 성과도 기준', 'known');
  add('zone-use', G, '용도지역(땅의 쓰임새)', z.house === 'ok' ? 'ok' : z.house === 'cond' ? 'warn' : 'fail', s.zone, '단독주택 허용 지역', '나라가 땅마다 지을 수 있는 건물을 정해 놨어. ' + z.note + '.', z.house === 'ok' ? '시·군 도시계획조례에 추가 제한이 없는지만 확인해.' : '토지이음에서 지번을 넣고 단독주택 가능 여부를 보고, 시·군 건축과에 전화해.', '국토계획법 시행령 제71조, 별표 2~22', 'known');
  if (s.zone === '농림지역' && A.site >= 1000) add('farm-1000', G, '농림지역 부지 크기', 'warn', n(A.site) + '㎡', '1,000㎡ 미만', '농어업인이 아니면 농림지역 단독주택은 부지 1,000㎡ 미만만 허용돼.', '땅을 나눠 1,000㎡ 미만으로 만들거나 농업인 주택 자격을 확인해.', '국토계획법 시행령 별표 21(2025년 개정)');
  const split = /주거/.test(s.zone) ? 60 : /상업|공업/.test(s.zone) ? 150 : /녹지/.test(s.zone) ? 200 : 60;
  if (A.site < split) add('min-lot', G, '너무 작은 땅', 'warn', n(A.site) + '㎡', split + '㎡ 이상', '땅을 나눌 때 지켜야 하는 최소 크기보다 작아. 이미 있던 필지면 지을 수 있는 경우가 많아.', '언제 나뉜 필지인지 토지대장으로 확인하고 건축과에 물어봐.', '건축법 제57조, 시행령 제80조');
  if (FARM.includes(s.landCategory)) {
    const lv = farmLevy(s, siteNet);
    add('farmland', G, '농지전용', 'warn', `지목 ${s.landCategory}` + (lv ? ` · 부담금 약 ${n(lv.total / 1e4, 0)}만원` : ''), '전용허가 또는 신고', `농지에 집을 지으려면 농사 말고 다른 용도로 쓰겠다는 허가를 받고 부담금을 내야 해. 부담금은 1㎡당 공시지가의 ${s.farmPromo ? '30' : '20'}%, 최대 5만원.` + (lv ? '' : ' 공시지가를 넣으면 금액을 어림해 줄게.'), '건축사에게 건축 인허가와 묶어서 신청해 달라고 해. 농업진흥지역 밖에 집 없는 농어업인 세대주가 짓는 660㎡ 이하 집은 신고로 되고 부담금도 감면돼.', '농지법 제34조·제35조·제38조');
  }
  if (FARM.includes(s.landCategory) && has && A.gross <= 33) add('shelter', G, '농촌체류형 쉼터로 둘 수 있나', 'info', n(A.gross) + '㎡', '33㎡ 이하 임시 숙소', '농사짓는 내 농지에 잠깐 머무는 숙소면 농지전용 없이 가설건축물 신고로 둘 수 있어. 계속 사는 집은 아니야. 한 번에 3년이고 몇 번 연장되는지는 시·군 건축조례가 정해(보통 3번, 모두 12년).', '농지가 쉼터와 데크·주차·정화조 자리를 더한 넓이의 2배 이상인지, 소방차가 들어올 길에 닿았는지 봐. 소화기와 감지기를 달고 농지대장에 올려.', '농지법 시행규칙 제3조의4, 건축법 제20조');
  if (s.landCategory === '임야') add('forestland', G, '산지전용', 'warn', '지목 임야', '산지전용허가 또는 신고', '산을 집터로 바꾸려면 허가를 받고 나무 심는 비용(대체산림자원조성비)을 미리 내야 해. 경사와 나무 양이 기준을 넘으면 아예 안 나와.', '사기 전에 산림부서에 지번으로 물어봐. 2026년 단가는 산림청 고시로 확인해.', '산지관리법 제14조·제19조');
  if (!['대', ...FARM, '임야'].includes(s.landCategory)) add('jimok', G, '지목', 'warn', s.landCategory, '대(집터)', '지목이 대가 아니면 땅 모양이나 용도를 바꾸는 허가가 붙을 수 있어.', '개발행위허가가 필요한지 시·군에 물어봐. 준공 후 지목을 대로 바꿔.', '국토계획법 제56조', 'known');
  if (s.nearForest) add('forest50', G, '산에서 50m 안', 'warn', '50m 이내', '산림재난 위험성 검토', '산사태 영향권으로 인정된 산 50m 안의 땅이면, 신고·허가를 낸 뒤 시·군이 지방산림청에 알리고 산림청이 위험을 검토한 의견을 낼 수 있어. 산지전용허가를 받는 땅은 빠져.', '산사태정보시스템에서 등급을 먼저 봐. 배수로, 옹벽, 불에 안 타는 외장을 도면에 넣어 둬.', '산림재난방지법 제10조');
  else add('forest50', G, '산에서 50m 안', 'info', '해당 없음으로 입력됨', '50m 이내면 검토', '산에서 50m 안이면 신고·허가를 낼 때 지방산림청이 산사태 위험을 검토할 수 있어.', '지도에서 가장 가까운 숲까지 재 봐. 50m 안이면 표시를 켜.', '산림재난방지법 제10조');
  if (s.disaster) add('disaster', G, '재해취약지역', 'warn', '해당', '신고 특례 제외', '홍수·산사태 위험 구역이면 시골 땅 신고 특례를 못 쓰고 추가 조건이 붙어.', '시·군 안전부서에 구역 이름과 조건을 확인해.', '건축법 제14조, 시행령 제11조');
  if (s.slopePct > 10) add('slope', G, '경사와 옹벽', 'warn', n(s.slopePct) + '%', '10% 이하면 수월', `10m 가는 동안 ${n(s.slopePct / 10)}m 높아져. 흙을 깎고 쌓으면 돈과 허가가 늘어. 2m 넘는 옹벽은 따로 축조신고 대상이야.`, '집을 등고선과 나란히 놓고 옹벽을 2m 아래로 나눠. 옹벽은 구조기술사에게 맡겨.', '건축법 제83조, 시행령 제118조');

  /* 크기 */
  G = '집 크기';
  const cov = coverageArea(d), bcr = cov / siteNet * 100, far = A.gross / siteNet * 100, near = (v, l) => v > l + 1e-9 ? 'fail' : v > l * .95 ? 'warn' : 'ok';
  const ordTxt = (by, cap) => by ? '조례값을 넣어서 봤어.' : `${cap}은 시행령 상한이야. 시·군 조례가 더 낮을 수 있으니 조례값을 넣어.`;
  add('bcr', G, '건폐율(땅을 덮는 비율)', near(bcr, L.bcr), `${n(bcr)}% (${n(cov)}㎡)`, `${L.bcr}% 이하 (${n(siteNet * L.bcr / 100)}㎡)`, `위에서 봤을 때 집이 땅을 얼마나 덮는지야. ${ordTxt(L.byOrd.bcr, L.cap + '%')}` + (cov > A.building + .05 ? ' 처마가 1m 넘게 나와서 넘은 부분도 더했어.' : ''), bcr > L.bcr ? `1층을 ${n(cov - siteNet * L.bcr / 100)}㎡ 줄이거나 일부를 2층으로 올려.` : `앞으로 ${n(siteNet * L.bcr / 100 - cov)}㎡ 더 덮을 수 있어. 창고나 덮개 달린 데크도 이 안에 들어가.`, '국토계획법 제77조, 시행령 제84조');
  add('far', G, '용적률(층을 다 더한 비율)', near(far, L.far), `${n(far)}% (${n(A.gross)}㎡)`, `${L.far}% 이하 (${n(siteNet * L.far / 100)}㎡)`, `모든 층 바닥을 더한 넓이를 땅 넓이로 나눈 값이야. ${ordTxt(L.byOrd.far, `${L.farMin}~${L.farCap}% 범위 중 ${L.farCap}%`)}`, far > L.far ? `연면적을 ${n(A.gross - siteNet * L.far / 100)}㎡ 줄여.` : `앞으로 ${n(siteNet * L.far / 100 - A.gross)}㎡ 여유 있어.`, '국토계획법 제78조, 시행령 제85조');
  const cap = floorCap(s.zone); if (A.floors > 2 || cap && A.floors > cap) add('floor-cap', G, '용도지역 층수', !cap ? 'info' : A.floors > cap ? 'fail' : 'ok', `${A.floors}층`, cap ? `${cap}층 이하` : '조례 확인', cap ? `${s.zone}은 4층까지만 지을 수 있어. 시·군 조례가 더 낮게 정한 곳도 있어.` : `${s.zone}은 이 앱이 아는 층수 한도가 없어. 그래도 조례나 지구단위계획이 층수를 정할 수 있어.`, cap && A.floors > cap ? `${cap}층으로 줄이거나, 층수 한도가 없는 용도지역의 땅을 찾아.` : '시·군 도시계획조례와 토지이용계획의 층수를 건축과에 물어봐.', '국토계획법 시행령 제71조, 별표 4·15~20');
  add('selfbuild', G, '직접 시공 한도', pp.selfBuild.ok ? (A.gross > 190 ? 'warn' : 'ok') : 'fail', n(A.gross) + '㎡', '200㎡ 이하', pp.selfBuild.why + '.', pp.selfBuild.ok ? '다가구·다중주택으로 바꾸면 작아도 직접 시공이 안 돼.' : `직접 지으려면 ${n(A.gross - 200)}㎡ 줄여. 아니면 종합건설사와 계약해.`, '건설산업기본법 제41조');
  add('permit', G, '신고냐 허가냐', 'info', pp.type, '100㎡ 이하 또는 시골 땅 200㎡ 미만·2층까지면 신고', pp.reasons.join('. ') + '.', pp.type === '건축신고' ? '신고도 건축사 설계도서가 필요해.' : '신고로 바꾸고 싶으면 면적과 층수를 줄여.', '건축법 제11조·제14조, 시행령 제11조');

  /* 길 */
  G = '길';
  const contact = roads.reduce((x, r) => Math.max(x, r.len), 0);
  if (exempt) add('road-contact', G, '도로에 닿기', contact ? 'ok' : 'info', contact ? m(contact) : '길 없음', '비도시 면 지역은 제외', '도시지역과 지구단위계획구역 밖의 면 지역은 접도 의무를 적용하지 않아. 그래도 차와 레미콘이 못 들어오면 집을 못 지어.', '실제 진입로 폭과 땅 주인을 확인해. 남의 땅이면 사용승낙서를 받아.', '건축법 제3조제2항·제44조');
  else add('road-contact', G, '도로에 닿기', contact >= 2000 ? 'ok' : 'fail', contact ? m(contact) : '길 없음', '2m 이상', '불이 나면 소방차가 들어와야 해. 그래서 땅이 도로에 2m 이상 닿아야 해.', contact ? '도로에 닿는 변을 2m 이상으로 넓혀. 옆 땅 일부를 사거나 교환해.' : '도로에 닿은 변을 골라 도로로 표시해. 정말 없으면 사지 마.', '건축법 제44조');
  roads.forEach(r => { const low = r.width < r.need, dead = r.deadEnd > 0; add('road-width-' + r.edge, G, `${edgeName(r.edge)} 도로 폭`, !low ? 'ok' : exempt ? 'info' : 'warn', m(r.width) + (dead ? ` · 막다른 길 ${m(r.deadEnd)}` : ''), m(r.need) + ' 이상',
    dead ? '막다른 길은 길수록 넓어야 해. 10m 미만은 2m, 35m 미만은 3m, 그 이상은 6m(도시지역 밖 읍·면은 4m).' : '건축법에서 도로는 보통 폭 4m 이상이어야 해. 좁으면 내 땅을 길로 내주고 물러나야 해.',
    low && !exempt ? `경계에서 ${m(r.retreat)} 물러나. 땅 넓이도 ${n(r.retreat * r.len / 1e6)}㎡ 빠져서 계산했어. 건너편이 하천·절벽이면 ${m(r.need - r.width)} 물러나야 해.` : low ? '법으로 물러날 의무는 없지만 공사차가 지나갈지 직접 확인해.' : '지적도의 도로와 실제 길이 맞는지 확인해.', '건축법 제2조·제46조, 시행령 제3조의3');
    if (!exempt && has) { const g = gaps[r.edge], gap = Math.min(g.wall.d, g.eave.d) - r.retreat; if (gap < 0) add('build-line-' + r.edge, G, `${edgeName(r.edge)} 건축선`, 'fail', floor2(g.eave.d), m(r.retreat) + ' 이상', '건축선은 건물이 넘어가면 안 되는 선이야. 처마도 걸리면 안 돼.', `집을 ${m(-gap)} 더 안쪽으로 옮겨.`, '건축법 제46조·제47조'); } });
  if (!exempt) roads.forEach(r => { const q = roads.find(o => o.edge === (r.edge + 1) % s.poly.length); if (!q || r.width >= 8000 || q.width >= 8000 || Math.min(r.width, q.width) < 4000) return;
    const c = cornerCut(s.poly, q.edge, r.width, q.width); if (c) add('corner-' + q.edge, G, '모퉁이 잘라내기', 'warn', `두 도로 ${m(r.width)}, ${m(q.width)}`, `모서리에서 각각 ${c}m`, '길모퉁이 땅은 차가 돌 때 보이도록 모서리를 세모로 비워야 해.', `모퉁이에서 양쪽으로 ${c}m씩 잰 두 점을 잇고, 그 바깥은 비워.`, '건축법 제46조, 시행령 제31조'); });

  /* 띄우기 */
  G = '띄우기';
  if (has) {
    const inside = houseInside(project, d, undefined, 'walls'), inE = houseInside(project, d);
    if (!inside || !inE) add('inside', G, '대지 안에 있기', 'fail', inside ? '처마가 넘어감' : '집이 넘어감', '전부 대지 안', '집은 처마 끝까지 내 땅 안에 있어야 해. 넘어가면 이웃이 철거를 요구할 수 있어.', '집을 끌어서 안쪽으로 옮기거나 자리 자동 잡기를 눌러.', '민법 제242조');
    const nb = gaps.filter(g => !roads.some(r => r.edge === g.index)), wall = nb.length ? nb.reduce((a, b) => a.wall.d < b.wall.d ? a : b) : null, eave = nb.length ? nb.reduce((a, b) => a.eave.d < b.eave.d ? a : b) : null;
    if (wall && inside && inE) {
      add('civil', G, '이웃 땅에서 0.5m', eave.eave.d < 500 ? 'fail' : wall.wall.d < 1000 ? 'warn' : 'ok', `외벽 ${floor2(wall.wall.d)}, 처마 ${floor2(eave.eave.d)}`, '0.5m 이상', '이웃 땅 경계에서 반 미터는 비워야 해. 여기서는 안전하게 처마 끝으로 재. 물 빠짐과 수리 공간도 필요해.', eave.eave.d < 500 ? `${edgeName(eave.index)}에서 ${m(500 - eave.eave.d)} 더 떨어뜨리거나 처마를 줄여.` : wall.wall.d < 1000 ? '법은 되지만 비계(작업 발판)와 실외기 자리가 빠듯해. 1m 이상 띄워.' : '측량 말뚝 기준으로 다시 재.', '민법 제242조');
      if (/전용주거/.test(s.zone)) add('open-space', G, '전용주거지역 옆 공간', eave.eave.d < 1000 ? 'fail' : 'ok', floor2(eave.eave.d), '1m 이상(조례 1~6m)', '전용주거지역은 이웃 경계에서 더 띄워야 해. 정확한 거리는 조례가 1m에서 6m 사이로 정해.', eave.eave.d < 1000 ? `${m(1000 - eave.eave.d)} 더 띄워.` : '시·군 건축조례의 대지 안의 공지 표를 확인해.', '건축법 제58조, 시행령 제80조의2, 별표 2');
      else add('open-space', G, '조례로 정한 빈 공간', 'info', floor2(eave.eave.d), '조례 확인', '시·군이 건축선이나 이웃 경계에서 더 띄우라고 정할 수 있어. 지구단위계획구역이면 특히 그래.', '건축조례의 대지 안의 공지 표와 지구단위계획 지침을 봐.', '건축법 제58조, 시행령 제80조의2');
    }
    const lim = nb.map(g => s.poly.map((_, i) => i === g.index ? [s.poly[i], s.poly[(i + 1) % s.poly.length]] : null).find(Boolean)), peek = [];
    d.floors.forEach(f => f.walls.forEach(w => w.ext && w.openings.forEach(o => { if (o.kind !== 'window') return; const half = wallThickness(H.system, true, project.site.climate) / 2, off = { N: [0, -half], S: [0, half], W: [-half, 0], E: [half, 0] }[w.face], p = [o.x + H.pos.x + off[0], o.y + H.pos.y + off[1]]; if (lim.some(([a, b]) => ptSeg(p, a, b).d < 2000)) peek.push(`${f.name} ${room(f, w)}`); })));
    if (peek.length) add('privacy', G, '이웃이 보이는 창', 'warn', `${peek.length}개: ${[...new Set(peek)].join(', ')}`, '경계 2m 안이면 가림막', '경계에서 2m 안쪽에 이웃집 안이 보이는 창을 내면 가림막을 달아야 해.', '창을 높이거나 불투명 유리, 가림 루버를 넣어. 옆이 빈 땅이면 나중에 집이 들어설 때를 생각해.', '민법 제243조, 건축법 시행령 제55조');
    if (SOLAR.test(s.zone)) {
      const w = sunCheck(project, d); if (w) add('north-sun', G, '정북 일조(북쪽 이웃 햇빛)', w.margin < 0 ? 'fail' : w.margin < 200 ? 'warn' : 'ok', `높이 ${m(w.h)} 지점에서 ${floor2(w.dist)}`, m(w.need) + ' 이상', '내 집이 북쪽 이웃 마당에 그늘을 지우니까 띄우는 거야. 높이 10m 이하는 1.5m, 10m 초과 17m 이하는 5m, 그 위는 높이의 절반. 2026년 11월 12일부터 바뀐 기준이야.', w.margin < 0 ? `집을 남쪽으로 ${m(-w.margin)} 옮기거나 북쪽 처마를 줄여.` : '조례가 더 띄우라고 할 수 있으니 확인해. 자석 나침반 말고 지도의 진북으로 재. 북쪽 옆 땅이 전용·일반주거지역이 아니면 이 규칙은 빠져.', '건축법 제61조, 시행령 제86조(2026-11-12 시행)');
    } else add('north-sun', G, '정북 일조(북쪽 이웃 햇빛)', 'ok', '적용 안 됨', '전용·일반주거지역만', `${s.zone}은 북쪽 이웃 때문에 물러날 의무가 없어.`, '의무는 없어도 북쪽에 집이 있으면 서로 그늘을 확인해.', '건축법 제61조, 시행령 제86조');
  } else add('empty', G, '집 배치', 'info', '방이 없음', '방 1개 이상', '아직 그린 방이 없어서 거리를 못 재.', '평면 설계에서 방을 먼저 그려.', '-', 'known');

  /* 마당과 설비 */
  G = '마당과 설비';
  const cars = parkingNeed(A.gross), spots = has ? parkingSpots(project, d, Math.max(1, cars)) : [];
  add('parking', G, '주차 자리', !cars || spots.length >= cars ? 'ok' : exempt || !roads.length ? 'warn' : 'fail', `${Math.min(spots.length, Math.max(cars, 1))}대 들어감`, cars ? `${cars}대 이상` : '의무 없음', '집이 50㎡를 넘으면 1대, 150㎡를 넘으면 100㎡마다 1대씩 늘어. 한 칸은 폭 2.5m, 길이 5m야. 조례나 도시지역 여부에 따라 달라질 수 있어.', cars && spots.length < cars ? '집을 도로에서 5m 이상 띄우거나 옆으로 밀어서 자리를 만들어.' : '도로에 붙여 넣은 자리야. 대문과 전봇대 위치도 같이 봐.', '주차장법 제19조, 시행령 별표 1');
  const exLand = /녹지/.test(s.zone) || /관리지역|농림|자연환경/.test(s.zone) && s.district !== '지구단위계획구역';
  if (A.site >= 200) add('green', G, '조경(나무 심는 땅)', exLand ? 'ok' : 'info', exLand ? '의무 없음' : `남는 땅 ${n(siteNet - cov)}㎡`, exLand ? '200㎡ 이상 도시 땅만' : A.site < 300 ? '대지의 10% 이상(더 완화된 조례 가능)' : '조례 비율', '200㎡ 이상 땅에 지으면 일부에 나무를 심어야 해. 녹지지역과 관리·농림지역은 빠져.', exLand ? '의무는 없지만 물 빠지는 쪽은 비워 둬.' : `조례 비율을 확인해. 10%면 ${n(A.site * .1)}㎡야.`, '건축법 제42조, 시행령 제27조');
  // 단독주택 처리대상인원 N = 2.0+(R-2)×0.5, 1인 하루 200L (환경부 고시 별표. 2.7은 공동주택 식)
  const people = 2 + (Math.max(2, d.floors.flatMap(f => f.rooms).filter(r => ['bed', 'master', 'study', 'living'].includes(r.type)).length) - 2) * .5, sewage = people * .2;
  if (/공공|하수도/.test(s.sewer)) add('sewer', G, '하수', 'ok', '공공하수도', '하수관 연결', '하수관이 있으면 정화조 없이 바로 연결하는 곳이 많아.', '연결 지점과 깊이를 하수과에 확인하고 배수설비 설치신고를 해. 오수·빗물이 한 관이면 정화조가 필요할 수 있어.', '하수도법 제27조·제34조', 'known');
  else add('sewer', G, '정화조', s.sewer === '오수처리시설' || sewage <= 2 ? 'info' : 'fail', `${s.sewer} · 하루 약 ${n(sewage, 2)}㎥(기준값, 확인 필요)`, '2㎥ 이하 정화조, 초과는 오수처리시설', '하수관이 없으면 화장실 물을 땅속 통에서 걸러 내보내. 특별대책지역과 수변구역은 기준이 더 빡빡해서 오수처리시설을 넣어야 해.', '등록업체가 설치하고 신고해야 해. 물 빼는 도랑이 남의 땅을 지나는지 꼭 봐.', '하수도법 제34조, 시행령 제24조');
  if (s.water !== '상수도') add('water', G, '물', 'warn', s.water, '상수도 또는 허가·신고된 우물', '상수도가 없으면 우물을 파야 해. 물이 안 나오거나 못 마실 물일 수 있어.', '이웃 우물 깊이와 수질을 물어보고, 지하수 신고와 수질검사를 해.', '지하수법 제8조', 'known');

  /* 방 */
  G = '집 안';
  d.floors.forEach(f => {
    add('ceiling-' + f.id, G, `${f.name} 천장 높이`, f.ceiling < 2100 ? 'fail' : f.ceiling < 2300 ? 'warn' : 'ok', m(f.ceiling), '2.1m 이상', '방 천장은 2.1m보다 낮으면 안 돼. 2.3m 아래면 키 큰 사람이 답답해.', f.ceiling < 2100 ? '층고를 올리거나 천장 속 공간을 줄여.' : '보통 2.4m면 편해.', '건축물방화구조규칙 제16조');
    lightGroups(f).forEach(g => {
      const nm = `${f.name} ${g.names.join('+')}`, a = g.area, lit = g.glass / a, air = g.vent / a, bad = lit < .1 || air < .05, need = Math.max(a * .1 - g.glass, 0), needV = Math.max(a * .05 - g.vent, 0);
      add(`light-${f.id}-${g.ids[0]}`, G, `${nm} 창 크기`, bad ? 'fail' : lit < .12 ? 'warn' : 'ok', `채광 ${n(g.glass, 2)}㎡, 환기 ${n(g.vent, 2)}㎡`, `채광 ${n(a * .1, 2)}㎡, 환기 ${n(a * .05, 2)}㎡ 이상`, '햇빛 창은 방 바닥의 10분의 1, 열리는 창은 20분의 1 이상이어야 해. 미닫이창은 반만 열리니 절반만 환기로 세었어.', bad ? `창을 ${n(Math.max(need, needV), 2)}㎡ 이상 키워. 법은 기준 밝기 조명이나 기계환기로 대신하는 예외도 둬.` : '창이 클수록 밝지만 열도 잘 새. 구조·단열 화면에서 같이 봐.', '건축물방화구조규칙 제17조');
    });
  });
  stairChecks(project, d).forEach(c => add(...c));
  const flat = d.roofs.some(r => r.type === '평지붕'), lowWin = d.floors.slice(1).flatMap(f => f.walls.flatMap(w => w.ext ? w.openings.filter(o => o.kind === 'window' && o.sill < 900).map(() => `${f.name} ${room(f, w)}`) : []));
  if (A.floors > 1 || flat) add('rail', G, '난간', 'info', flat ? '평지붕·테라스 있음' : '2층 있음', '1.2m 이상', '사람이 나갈 수 있는 옥상이나 2층 테라스에는 1.2m 난간이 필요해. 초등학교 1학년 키쯤 되는 높이야.', '난간 살 간격은 아이 머리가 안 들어가게 10cm 이하로. 못 나가는 지붕이면 문을 내지 마.', '건축법 시행령 제40조');
  if (lowWin.length) add('low-window', G, '2층 낮은 창', 'warn', [...new Set(lowWin)].join(', '), '창 아래 0.9m 이상 권장', '창턱이 낮으면 아이가 넘어가 떨어질 수 있어. 이건 안전 권장값이야.', '창을 올리거나 창 앞에 1.2m 난간을 달아.', '안전 권장(단독주택 의무 아님, 확인 필요)', 'known');
  const smoke = d.floors.reduce((x, f) => x + f.rooms.filter(r => ['living', 'kitchen', 'bed', 'master', 'study', 'dress'].includes(r.type)).length, 0);
  add('smoke', G, '화재감지기와 소화기', 'info', `감지기 ${smoke}개, 소화기 ${A.floors}개부터`, '구획된 방마다 1개, 층마다 소화기', '불은 자는 동안이 제일 위험해. 단독주택도 감지기와 소화기가 의무야. 개수 기준은 시·도 조례가 정해.', '건전지 10년짜리 단독경보형을 방마다 달아. 주방은 열감지식이 오작동이 적어.', '소방시설법 제10조, 시행령 제10조');

  /* 안전·행정 */
  G = '구조와 행정';
  add('architect', G, '설계는 건축사', 'info', pp.type, '건축사 설계', pp.architectNote + '. 이 앱은 건축사에게 넘길 수준까지 만들어 비용과 시간을 줄이는 도구야.', '도면 묶음과 이 판정표를 건축사에게 주고 검토 견적을 받아.', '건축법 제23조');
  add('supervision', G, '공사감리', 'info', pp.type === '건축신고' ? '의무 아님' : '필요', pp.type === '건축신고' ? '허가 대상만' : '건축사 감리', '감리는 도면대로 짓는지 따로 확인하는 일이야. ' + pp.supervision + '.', '감리와 별개로 덮기 전 사진을 단계마다 남겨.', '건축법 제25조, 시행령 제19조·제19조의2');
  add('structure', G, '구조안전 확인서', 'info', `${A.floors}층, ${H.system}`, '착공신고 때 제출', '집은 작아도 지진에 버티는지 설계자가 확인하고 서류를 내야 해. 2017년 12월부터 주택은 크기와 상관없이 대상이야.', H.system === '목구조' ? '벽으로 버티는 경량목구조는 기둥·보 목구조 완화가 안 될 수 있어. 건축사에게 확인해.' : '구조 계산이나 소규모건축구조기준 적용을 건축사에게 확인해.', '건축법 제48조, 시행령 제32조');
  if (A.floors >= 3 || A.height >= 9000) add('fire', G, '불에 강한 외벽', 'warn', `${A.floors}층, 높이 ${m(A.height)}`, '3층 이상 또는 9m 이상', '이 크기부터는 외벽 마감과 단열재에 불에 잘 안 타는 재료를 써야 해. 한 가족용 단독주택은 3층이어도 기둥·보 내화구조 의무에서는 빠져. 다가구는 달라.', '스티로폼 외단열 대신 준불연 단열재를 넣고 시험성적서를 받아.', '건축법 제50조·제52조, 시행령 제56조·제61조');
  const rc = H.system === '철근콘크리트', lift = hasLift(project) && liftOf(d), f5 = d.floors.slice(4).reduce((a, f) => a + f.area, 0);
  if (A.floors >= 3) add('engineer', G, '구조기술사 계산', A.floors >= 4 ? 'warn' : 'info', `${A.floors}층, ${H.system}`, '6층 이상·3층 이상 필로티는 의무', '5층까지의 단독주택은 보통 의무 협력 대상이 아니야. 하지만 높아질수록 지진과 바람에 미는 힘이 크게 늘어서 이 앱의 간이 계산으로는 부족해.', A.floors >= 4 ? '설계 계약에 건축구조기술사 구조계산을 꼭 넣어. 1층을 기둥만 세워 비우면(필로티) 의무야.' : '1층을 기둥만 세워 비우면(필로티) 3층부터 의무야. 아니어도 구조계산을 권해.', '건축법 시행령 제91조의3, 제32조');
  if (A.floors >= 5) add('stair-high', G, '5층 피난계단', rc && f5 <= 200 ? 'ok' : 'warn', `5층 ${n(f5)}㎡, ${H.system}`, '피난계단, 또는 내화구조이면서 5층 넓이 200㎡ 이하', '5층부터는 계단이 불과 연기를 막는 피난계단이어야 해. 기둥·보·바닥이 불에 견디는 구조이고 5층 넓이가 200㎡ 이하면 빠져.', rc && f5 <= 200 ? '철근콘크리트라 예외에 들어. 콘크리트 두께가 내화구조 기준에 맞는지 건축사에게 확인해.' : rc ? '5층을 200㎡ 이하로 줄이거나 계단을 방화문으로 막힌 계단실로 만들어.' : '구조를 철근콘크리트로 바꾸는 게 제일 간단해. 아니면 계단을 내화 벽과 방화문으로 막고 건축사와 정해.', '건축법 시행령 제35조');
  if (A.floors >= 4 || lift) add('lift-duty', G, '엘리베이터 의무', 'ok', lift ? `${lift.stops.length}개 층에 있음` : `${A.floors}층, 없음`, '6층 이상이면서 2,000㎡ 이상일 때 의무', '이 집 크기에서는 달아도 되고 안 달아도 돼.', lift ? '달기로 했으니 설치검사와 점검은 꼭 받아야 해.' : '4층부터는 짐과 몸이 힘들어. 나중에 달 자리만이라도 층마다 같은 곳에 비워 둬.', '건축법 제64조, 시행령 제89조');
  if (lift) add('lift-check', G, '엘리베이터 신고와 검사', 'info', `${lift.stops.length}개 층, 운행거리 ${n(lift.travel / 1000)}m`, '설치신고 10일 안, 합격 전 운행 금지', '설치가 끝나면 업체가 10일 안에 신고하고, 설치검사에 합격해야 탈 수 있어. 그 뒤 자체점검은 원칙이 월 1회고(의무로 단 게 아니면 3개월 안에서 조정 가능), 단독주택 정기검사는 2년마다야.', '설치검사 날에 책임보험을 들고, 30일 안에 관리자를 알려. 집주인이 직접 관리하면 관리교육을 받아.', '승강기 안전관리법 제27조~제32조, 시행규칙 제46조·제54조');
  if (lift || A.gross > 331 || A.site > 662) add('luxury', G, '고급주택 취득세', 'info', lift ? `엘리베이터 ${LIFT.kg}kg` : `연면적 ${n(A.gross)}㎡, 대지 ${n(A.site)}㎡`, '시가표준액 9억원 이하면 해당 없음', '시가표준액이 9억원을 넘는 집은 연면적 331㎡ 초과, 대지 662㎡ 초과, 200kg 넘는 엘리베이터 중 하나만 걸려도 고급주택이라 취득세가 크게 올라.', lift ? `정격하중 ${LIFT.tax}kg 이하 제품으로 견적을 받아. 계약서에 하중을 적어 둬.` : '시가표준액이 얼마일지 시·군 세무과에 물어봐.', '지방세법 시행령 제28조');
  add('insul', G, '단열 지역', 'info', s.climate, '지역별 기준', '추운 지역일수록 단열재가 두꺼워야 해. 강원 대부분과 경기 북부는 중부1, 서울·경기 남부·충청은 대체로 중부2야.', '구조·단열 화면에서 벽·지붕·창 값을 확인해. 2026년 7월 8일 시행 고시의 별표 값으로 계산해.', '녹색건축물법, 건축물의 에너지절약설계기준 별표 1');
  add('insurance', G, '산재·고용보험', 'info', n(A.gross) + '㎡', '산재는 작은 공사도 대상', '사람을 한 명이라도 쓰면 다칠 수 있어. 2018년 7월부터 건축주가 직접 하는 작은 공사도 산재보험 대상이야.' + (A.gross > 100 ? ' 100㎡를 넘어서 고용보험도 들어야 해.' : ' 등록업체가 아닌 건축주가 직접 짓는 100㎡ 이하 집은 고용보험이 빠져. 산재보험은 그대로 들어야 해.'), '공사 시작 14일 안에 근로복지공단에 성립신고해. 빠뜨리고 사고 나면 보험금 일부를 물어내.', '산재보험법 시행령 제2조, 고용보험법 시행령 제2조');
  return isComplex(project) ? useRules(project, d, out, pp) : out;
}

/** 이 벽에 붙은 방 이름 */
const room = (f, w) => { const r = f.rooms.find(r => w.rooms.includes(r.id)); return r ? r.name : '외벽'; };
/** 도로 모퉁이 후퇴 거리(m). 120도 이상은 없음 */
function cornerCut(P, i, w1, w2) {
  const p = P[i], a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]];
  const ang = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))) * 180 / Math.PI;
  if (ang >= 119.95) return 0; const big = (w1 >= 6000) + (w2 >= 6000); return ang < 89.95 ? [2, 3, 4][big] : [2, 2, 3][big];
}
/** 벽 없이 트인(open) 방끼리는 한 방으로 묶어 창 면적을 센다 */
export function lightGroups(f) {
  const need = f.rooms.filter(r => ['living', 'kitchen', 'bed', 'master', 'study'].includes(r.type)), par = new Map(need.map(r => [r.id, r.id])), find = i => par.get(i) === i ? i : find(par.get(i));
  f.walls.forEach(w => { const [a, b] = w.rooms; if (par.has(a) && par.has(b) && w.openings.some(o => o.kind === 'open')) par.set(find(a), find(b)); });
  const G = new Map();
  need.forEach(r => { const k = find(r.id), g = G.get(k) || { ids: [], names: [], area: 0, glass: 0, vent: 0 }; G.set(k, g); g.ids.push(r.id); g.names.push(r.name || ROOM_TYPES[r.type].label); g.area += r.area; });
  f.walls.forEach(w => { if (!w.ext) return; const id = w.rooms.find(Boolean); if (!par.has(id)) return; const g = G.get(find(id));
    w.openings.forEach(o => { if (o.kind !== 'window') return; const a = o.w * o.h / 1e6; g.glass += a; g.vent += a * (/고정/.test(o.style) ? 0 : /미서기|미닫이/.test(o.style) ? .5 : 1); }); });
  return [...G.values()];
}
/** 계단실이 있고 디딤판이 들어가는지 */
function stairChecks(project, d) {
  const res = [], thick = wallThickness(project.house.system, false), G = '집 안', law = '건축법 시행령 제48조, 건축물방화구조규칙 제15조';
  d.floors.slice(0, -1).forEach((f, i) => {
    const up = d.floors[i + 1], st = f.rooms.filter(r => r.type === 'stairs'), id = 'stair-' + f.id, title = `${f.name}에서 ${up.name} 계단`;
    if (!st.length) return res.push([id, G, title, 'fail', '계단실 없음', '계단실 1개', '위층으로 올라갈 길이 없어.', '평면에서 1층과 2층 같은 자리에 계단 방을 넣어. 폭 2.1m, 길이 3.6m면 꺾인 계단이 들어가.', law, 'known']);
    const fits = (r, rise, run) => { const cnt = Math.ceil(f.height / rise), s = Math.min(r.w, r.h) - thick, l = Math.max(r.w, r.h) - thick; // 직선 또는 ㄷ자(참 900)
      return (s >= 900 && l >= (cnt - 1) * run) || (s >= 1700 && l >= Math.ceil((cnt - 2) / 2) * run + 900); };
    const good = st.some(r => fits(r, 180, 260)), tight = st.some(r => fits(r, 200, 230)), over = up.rooms.some(u => ['stairs', 'void'].includes(u.type) && st.some(r => Math.min(u.x + u.w, r.x + r.w) - Math.max(u.x, r.x) > 600 && Math.min(u.y + u.h, r.y + r.h) - Math.max(u.y, r.y) > 600));
    const cnt = Math.ceil(f.height / 180), r = st[0];
    res.push([id, G, title, !over || !tight ? 'fail' : good ? 'ok' : 'warn', `${m(r.w)}×${m(r.h)}` + (over ? '' : ', 위층과 안 맞음'), `단 높이 18cm, 디딤 26cm로 ${cnt}단`, '한 단이 너무 높으면 넘어지고 디딤이 좁으면 발이 미끄러져. 18cm·26cm는 편한 권장값이야. ' + (d.areas.gross > 200 ? '200㎡를 넘어서 계단 폭·참 기준도 법으로 지켜야 해.' : '200㎡ 이하 집은 법의 계단 치수 기준을 적용하지 않아.'), !over ? '위층 같은 자리에도 계단 방을 놓아.' : good ? '머리 위 공간도 2.1m 이상 남겨.' : `계단실을 폭 ${m(1700 + thick)}, 길이 ${m(Math.ceil((cnt - 2) / 2) * 260 + 900 + thick)} 이상으로 키워.`, law]);
  });
  return res;
}
/** 판정 개수 요약 */
export const summarize = rs => rs.reduce((o, r) => (o[r.status]++, o), { ok: 0, warn: 0, fail: 0, info: 0 });
