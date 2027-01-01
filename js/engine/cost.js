// 총사업비 계산. 순수 함수, DOM 없음.
// 흐름: 물량표(직접비) → 간접비 → 세금·부담금 → 예비비. 모든 금액은 원.
// 부가세는 taxes 묶음에 따로 모으고, 묶음마다 withVat(부가세 포함 실제 나갈 돈)도 같이 준다.
import { PYEONG } from '../core/model.js';
import { STAGES } from '../data/stages.js';
import { computeBOQ, applyPrices } from './boq.js';
import { computeSchedule, summarize } from './schedule.js';
import { LIFT, liftOf } from './lift.js';
import { complexOf } from './boq/complex.js';
import { useOf } from '../data/uses.js';

export const COST_AS_OF = '2026-12-30';
/** ok:true = 검색으로 법령·공공기관 자료 내용을 확인. false = 2차 자료이거나 최신 값 확인 필요 */
export const SOURCES = [
  { text: '새로 지은 집(원시취득) 취득세 2.8%. 지자체 조례로 조금 달라질 수 있어', law: '지방세법 제11조·제14조', url: 'https://etax.seoul.go.kr/AcqutaxCalcAction.view?lnb_id=0610&gl_gubun=l&gnb_id=0610', ok: true },
  { text: '원시취득 지방교육세 0.16%', law: '지방세법 제151조', url: 'https://etax.seoul.go.kr/AcqutaxCalcAction.view?lnb_id=0610&gl_gubun=l&gnb_id=0610', ok: true },
  { text: '농어촌특별세 0.2%. 국민주택 규모(85㎡, 수도권 밖이면서 도시지역이 아닌 읍·면은 100㎡) 이하는 안 내. 신축에도 그대로 적용되는지는 세무과에 확인', law: '농어촌특별세법 제4조, 주택법 제2조', url: 'https://www.olta.re.kr/explainInfo/authoInterpretationDetail.do?num=60098533', ok: false },
  { text: '취득세 계산 바탕에 공사비, 설계비 같은 간접비, 의무 부담금이 들어가고 부가세는 빠져', law: '지방세법 시행령 제18조', url: 'https://law.go.kr/법령/지방세법시행령/제18조', ok: true },
  { text: '농지보전부담금: 농업진흥지역 공시지가 30%, 진흥지역 밖 20%(2024년 7월에 30%에서 내려감)', law: '농지법 시행령 제53조', url: 'https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=1815&ccfNo=2&cciNo=3&cnpClsNo=1', ok: true },
  { text: '농지보전부담금 한도 ㎡당 5만원', law: '농지법 시행규칙 제47조의2', url: 'https://njy.mafra.go.kr/nnjy/main/farmlandInfo/farmlandExchgPayCalc.do', ok: true },
  { text: '대체산림자원조성비 2026년: 준보전산지 8,340원, 보전산지 10,840원, 제한지역 16,680원/㎡ + 공시지가의 1000분의 1(최대 8,340원). 2027년 금액은 새 고시 확인', law: '산림청고시 제2026-16호', url: 'https://forest.go.kr/newkfsweb/html/HtmlPage.do?pg=%2Ffli%2FUI_KFS_7002_010100.html&orgId=fli&mn=KFS_02_05_02_01', ok: true },
  { text: '건축허가 때 사는 국민주택채권 ㎡당 금액. 2022년 개정 별표로 봤고 그 뒤 개정은 확인 못 함', law: '주택도시기금법 시행령 별표', url: 'https://www.law.go.kr/LSW/flDownload.do?gubun=&flSeq=113100233&bylClsCd=110201', ok: false },
  { text: '부가세 면제: 등록한 건설업자가 국민주택 규모 이하 집을 지어줄 때. 자재를 직접 사면 부가세를 내', law: '조세특례제한법 제106조, 시행령 제106조', url: 'https://albup.co.kr/page/interpretation_detail.php?com_idx=1297', ok: false },
  { text: '2026년 산재보험료율 건설업 3.5%, 일반 건설공사 노무비율 27%. 이 고시는 2026년 12월 31일까지야. 2027년 착공이면 새 고시 확인', law: '고용노동부고시 제2025-119호 외', url: 'http://www.csr.co.kr/pds_data/san2026.htm', ok: true },
  { text: '연면적 100㎡ 이하 집을 건축주가 직접 지으면 고용보험은 빠져. 등록 건설업자가 지으면 그대로 내. 산재보험은 직영이어도 내', law: '고용보험법 시행령 제2조', url: 'https://www.law.go.kr/법령/고용보험법시행령', ok: true },
  { text: '고용보험료율 2.05%는 가정값. 근로복지공단(1588-0075)에 확인', law: '보험료징수법 시행령', url: 'https://www.comwel.or.kr', ok: false },
  { text: '전기 시설부담금 5kW까지 공중 306,000원, 땅속 588,000원, 넘는 1kW마다 121,000원(부가세 별도). 최신 값인지 한전 123에 확인', law: '한전 전기공급약관 별표4', url: 'https://cyber.kepco.co.kr/ckepco/front/jsp/CY/D/C/CYDCHP00404.jsp', ok: false },
  { text: '수도 시설분담금 15mm 268,000원은 인천 사례. 지자체마다 달라', law: '인천광역시 상수도 고시', url: 'https://www.incheon.go.kr/water/WA020101/3077781', ok: false },
  { text: '농촌주택개량사업: 신축 최대 2억 5천만원, 고정 연 2%(만 40세 미만 1.5%), 연면적 150㎡ 이하, 취득세 최대 280만원 감면. 2027년 공고는 군청에 확인', law: '2026년 평창군·이천시·제주시 공고 보도', url: 'https://www.shinailbo.co.kr/news/articleView.html?idxno=5065420', ok: true },
  { text: '땅 살 때 취득세: 농지 3%, 그 밖 4%. 여기에 농특세와 교육세를 더해 3.4%, 4.6%로 계산. 감면은 뺀 값', law: '지방세법 제11조', url: 'https://www.easylaw.go.kr/CSP/CnpClsMainBtr.laf?popMenu=ov&csmSeq=649&ccfNo=4&cciNo=3&cnpClsNo=2', ok: false },
  { text: '가게가 딸린 건물: 새로 지으면 집이든 가게든 취득세 2.8%, 지방교육세 0.16%로 같아. 농어촌특별세 0.2%는 85㎡(읍·면 100㎡) 이하 집 몫만 빼고 계산했어', law: '지방세법 제11조, 지자체 신축 세율 안내를 검색으로 대조', url: 'https://www.haeontax.com', ok: true },
  { text: '가게 공사 몫에는 부가세 10%. 집 몫은 집 하나하나가 85㎡ 이하이고 등록 건설업자가 지을 때만 면제. 집과 가게를 나누는 법은 못 찾아서 바닥면적 비율로 어림했어. 가게 몫 부가세는 사업자등록을 하면 돌려받을 수 있는지 세무사에게 물어봐', law: '조세특례제한법 제106조, 시행령 제106조', url: 'https://albup.co.kr/page/interpretation_detail.php?com_idx=1297', ok: false },
  { text: '가게 국민주택채권 ㎡당 1,300원, 소방시설 종류와 개수, 하수도 부담금은 어림값. 원문 확인 못 함', law: '주택도시기금법 시행령, 소방시설법 시행령 별표 4, 지자체 조례', url: '', ok: false },
  { text: '다가구·다세대는 200㎡ 이하라도 건설사업자가 지어야 해. 가게만 있거나 집이 한 채뿐인 상가주택은 200㎡까지 직접 지을 수 있어', law: '건설산업기본법 제41조', url: 'https://www.law.go.kr/법령/건설산업기본법', ok: true },
  { text: '200㎡ 넘는 집은 건설사업자가 지어야 해', law: '건설산업기본법 제41조', url: 'https://www.law.go.kr/법령/건설산업기본법', ok: true },
  { text: '엘리베이터 값(2~3층 주택용 약 3,500만원), 점검비, 검사 수수료는 언론·업계 공개값을 참고한 추정. 승강로 공사비는 공개값을 못 찾아 어림', law: '공식 고시가 아님. 업체 3곳 견적으로 바꿔', url: 'https://www.hapt.co.kr/news/articleView.html?idxno=169587', ok: false },
  { text: '설계비, 감리비, 구조 확인, 조사, 보험, 법무사, 도급사 관리비·이윤 비율', law: '공식 기준이 아닌 추정 대표값. 견적으로 바꿔', url: '', ok: false }
];

/** 화면 설정(ext.budget)의 기본값. 매번 새 객체 */
export const budgetInit = () => ({ mode: '', region: '', over: {}, later: [], contingency: null, invoice: 50, ohp: 15, rural: false, yard: false, reserveForest: false, ledger: [], loan: {} });

/** 엘리베이터가 해마다 먹는 돈(원, 부가세 별도, 추정). 점검은 실제 평균 계약 월 99,200원 보도, 정기검사는 2년마다 약 13만원 공표값 참고 */
export const LIFT_YEAR = { install: 260000, care: 1200000, insure: 50000, check: 65000, power: 120000 };
export const liftYear = () => LIFT_YEAR.care + LIFT_YEAR.insure + LIFT_YEAR.check + LIFT_YEAR.power;

const FARM = ['전', '답', '과수원'], METRO = /^\s*(서울|경기|인천)/;
const won = n => Math.round(n).toLocaleString('ko-KR'), sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
/** 국민주택채권 ㎡당 매입액(단독주택, 허가 때) */
export const bondRate = (a, limit = 85) => a <= limit ? 0 : a < 100 ? 300 : a < 132 ? 1300 : a < 165 ? 2400 : a < 231 ? 5000 : a < 330 ? 10000 : a < 660 ? 17000 : 28000;

/** 설정을 풀어서 계산 조건으로. 직영은 200㎡까지만 */
export function costOptions(project, d, over = {}) {
  const b = { ...budgetInit(), ...(project.ext?.budget || {}), ...over }, s = project.site, gross = d.areas.gross, address = project.meta?.address || '';
  const x = complexOf(project, d), selfOk = x ? x.self : gross <= 200, mode = !selfOk ? '도급' : b.mode === '도급' ? '도급' : '직영';
  const region = b.region || (address.trim() ? (METRO.test(address) ? '수도권' : '비수도권') : ''), eup = s.admin ? s.admin !== '동' : !!s.eupmyeon;
  // 주소를 모르면 돈이 더 드는 쪽(85㎡)으로 잡는다
  const limit = region === '비수도권' && eup && /관리지역|농림지역|자연환경보전지역/.test(s.zone) ? 100 : 85;
  if (x) { // 세대마다 따로 본다. 전용면적 대신 벽 중심선 넓이라 실제보다 조금 크게 잡힌다
    const big = x.homes.filter(u => u.area > limit), own = x.homeArea + x.shopArea, taxed = own ? +((x.shopArea + big.reduce((s, u) => s + u.area, 0)) / own).toFixed(6) : 1;
    return { ...b, mode, selfOk, region, limit, x, big: big.length, taxed, small: taxed === 0, contingency: b.contingency ?? (mode === '직영' ? 15 : 10) };
  }
  return { ...b, mode, selfOk, region, limit, small: gross <= limit, contingency: b.contingency ?? (mode === '직영' ? 15 : 10) };
}

/**
 * computeCost(project, d, boq?, over?) — boq 를 안 주면 물량표에 고친 단가를 덮어 쓴다. over 로 설정을 임시로 바꿔 비교한다.
 * → { groups:[{id,name,kind:'direct'|'indirect'|'tax'|'reserve',amount,withVat,items:[{id,name,amount,basis,stage,vat,sure}]}], direct, indirect, taxes, vat, contingency, total, perPyeong, buildPerPyeong, land:{price,tax,total}, options }
 * total 에 땅값은 없다.
 */
export function computeCost(project, d, boq, over = {}) {
  const o = costOptions(project, d, over), x = o.x, s = project.site, gross = d.areas.gross, py = gross / PYEONG, area = d.areas.site;
  const all = boq || applyPrices(computeBOQ(project, d), project.ext?.materials?.prices), list = all.filter(i => !o.later.includes(i.id));
  const self = o.mode === '직영', live = gross > 0, months = Math.round((summarize(computeSchedule(project, d))?.buildDays || 0) / 3.04) / 10; // 공정표와 같은 공사 기간(땅 파기~사용승인)

  /* 직접비: 공정별 자재 + 시공 */
  const laborVat = self ? Math.min(100, Math.max(0, +o.invoice || 0)) / 1000 : x ? +(.1 * o.taxed).toFixed(7) : o.small ? 0 : .1; // 시공비 부가세율
  const groups = STAGES.map(st => {
    const rows = list.filter(i => i.stage === st.id), material = sum(rows, i => i.amount), labor = sum(rows, i => i.laborAmount);
    return { id: st.id, name: st.name, kind: 'direct', material, labor, amount: material + labor, withVat: material * 1.1 + labor * (1 + laborVat),
      items: rows.map(i => ({ id: i.id, name: i.name, amount: i.amount + i.laborAmount, basis: i.formula, stage: st.id })) };
  }).filter(g => g.items.length);
  const direct = sum(groups, g => g.amount), material = sum(groups, g => g.material), labor = direct - material;

  /* 간접비·세금 묶음 만들기. 금액을 직접 고치면(over[id]) 그 값이 이긴다 */
  const make = (id, name, kind, rows) => {
    const items = rows.filter(Boolean).map(([iid, n, amount, basis, stage, { vat = false, sure = false } = {}]) => {
      const v = o.over[iid], edited = v !== undefined && v !== null && v !== '' && Number.isFinite(+v) && +v >= 0;
      return { id: iid, name: n, base: Math.round(amount), amount: Math.round(edited ? +v : amount), basis, stage, vat, sure, edited };
    });
    const g = { id, name, kind, amount: sum(items, i => i.amount), withVat: sum(items, i => i.amount * (i.vat ? 1.1 : 1)), items }; if (items.length) groups.push(g); return g;
  };
  const V = { vat: true }, permit = x ? true : gross > 100 && !(/관리지역|농림지역|자연환경보전지역/.test(s.zone) && gross < 200 && d.floors.length < 3 && s.district !== '지구단위계획구역' && !s.disaster);
  const convert = s.landCategory !== '대', wood = ['목구조', '경량철골'].includes(project.house.system);
  const heat = project.house.finishes.heating || '', lift = liftOf(d), kw = x ? x.kw : (/전기|히트펌프|지열/.test(heat) ? 10 : 5) + (lift ? LIFT.kw : 0), nf = d.floors.length, up = 1 + Math.max(0, nf - 2) * .4; // up=3층부터 구조계산이 커지는 몫
  const ins = Math.round(direct * .27), publicPrice = s.publicPrice > 0 ? s.publicPrice : (s.landPricePerM2 || 0) * .65, guess = s.publicPrice > 0 ? '' : '공시지가를 몰라서 시세의 65%로 가정. ';
  const farmUnit = Math.min(50000, publicPrice * (s.farmPromo ? .3 : .2)), forestUnit = (o.reserveForest ? 10840 : 8340) + Math.min(8340, publicPrice / 1000);
  let soft = [];
  if (live) soft = [
    make('design', '설계·감리', 'indirect', [
      x ? ['design', '건축사 설계·인허가 대행', Math.max(15e6, gross * 14e4), `연면적 ${won(gross)}㎡ × 14만원, 최소 1,500만원. ${useOf(project).name} 추정`, 'prep', V]
        : ['design', '건축사 설계·인허가 대행', Math.max(8e6, gross * 12e4), `연면적 ${won(gross)}㎡ × 12만원, 최소 800만원. 추정`, 'prep', V],
      ['struct', '구조 확인(구조계산)', (wood ? 15e5 + Math.max(0, gross - 100) * 5000 : 25e5 + Math.max(0, gross - 100) * 8000) * up, `${project.house.system} ${nf > 2 ? `${nf}층 추정(층마다 40% 더). 구조기술사 계산으로 맡겨` : '소형주택 추정. 내진 확인서 포함인지 물어봐'}`, 'prep', V],
      x?.piloti.area > .5 && ['piloti', '필로티 구조기술사 협력·현장 확인', 3e6, '기둥 철근 확인까지 추정. 3층 이상 필로티는 구조기술사가 꼭 들어와야 해', 'frame', V],
      x?.strict && ['firedesign', '소방 설계·감리', Math.max(25e5, gross * 8000), '㎡당 8천원, 최소 250만원 추정. 대상인지는 소방서에 확인 필요', 'prep', V],
      x ? ['super', '공사감리', Math.max(8e6, gross * 6e4), '㎡당 6만원, 최소 800만원 추정. 작은 임대·분양 주택은 허가권자가 감리자를 골라 주기도 해', 'frame', V]
        : permit ? ['super', '공사감리', Math.max(5e6, gross * 5e4), '허가 대상이라 감리 필요. ㎡당 5만원, 최소 500만원. 추정', 'frame', V]
        : ['super', '건축사 현장 점검 4회', 12e5, '신고 대상은 감리 의무가 없어. 기초, 골조, 단열, 준공 때 1회 30만원 추정. 초보면 빼지 마', 'frame', V],
      ['approve', '준공도면·사용승인 대행', 1e6, '추정. 설계 계약에 넣으면 따로 안 들어', 'approval', V]
    ]),
    make('survey', '조사·인허가', 'indirect', [
      ['soil', '지반조사(땅 단단한지 시험)', x || gross > 150 || d.floors.length > 2 ? 18e5 : 8e5, x || gross > 150 || d.floors.length > 2 ? '시추 1~2공 추정' : '평판재하시험 1회 추정. 메운 땅이면 시추로 바꿔(약 150만원 이상)', 'prep', V],
      ['fee', '허가 수수료·등록면허세·서류', 1e5, '금액은 시·군과 면적마다 달라. 넉넉히 잡은 값', 'permit'],
      (convert || s.slopePct > 10) && ['civilplan', '토목 설계(전용·개발행위)', 35e5, `${convert ? `지목 ${s.landCategory}` : '경사 10% 초과'}. 토목측량업체 도면이 따로 필요. 추정`, 'prep', V],
      FARM.includes(s.landCategory) && ['farm', '농지보전부담금', farmUnit * area, `${guess}${won(farmUnit)}원/㎡(공시지가 ${s.farmPromo ? 30 : 20}%, 최대 5만원) × ${won(area)}㎡ 전체 전용 기준`, 'permit', { sure: s.publicPrice > 0 }],
      s.landCategory === '임야' && ['forest', '대체산림자원조성비', forestUnit * area, `${won(forestUnit)}원/㎡(${o.reserveForest ? '보전산지' : '준보전산지'}, 2026년) × ${won(area)}㎡`, 'permit', { sure: s.publicPrice > 0 }],
      s.landCategory === '임야' && ['restore', '산지복구비 보증보험료', 5e5, '복구비를 맡기는 대신 보증보험으로. 추정', 'permit']
    ]),
    lift && make('lift', '엘리베이터 검사·첫해 관리', 'indirect', [
      ['lift-insp', '설치검사 수수료', LIFT_YEAR.install, '공동주택 6층 승객용 공표값 약 25만원을 참고한 추정. 제품값에 들었으면 0원', 'approval', V],
      ['lift-first', '첫해 점검·보험', LIFT_YEAR.care + LIFT_YEAR.insure, `점검 월 10만원 × 12 + 책임보험 추정. 해마다 약 ${won(liftYear() / 1e4)}만원이 계속 들어(전기·정기검사 포함)`, 'approval', V]
    ]),
    make('utility', '전기·수도·하수 부담금', 'indirect', [
      ['kepco', '한전 시설부담금', 306000 + Math.max(0, kw - 5) * 121000, `계약전력 ${kw}kW 가정${lift ? `(엘리베이터 ${LIFT.kw}kW 포함)` : ''}, 전봇대 연결. 땅속이면 5kW까지 58만 8천원. 200m보다 멀면 거리만큼 더`, 'civil', V],
      s.water === '상수도' && x ? ['water', '수도 시설분담금', 268000 * (x.nh + x.ns), `계량기 ${x.nh + x.ns}개 × 268,000원(인천 15mm 사례). 가게가 큰 관을 쓰면 더 비싸. 수도사업소에 확인`, 'civil'] : s.water === '상수도' && ['water', '수도 시설분담금', 268000, '인천 15mm 사례. 수도사업소에 확인. 인입 공사비는 외부·부대에 있음', 'civil'],
      s.sewer === '공공하수도' && x ? ['sewer', '하수도 원인자부담금', 1e6 * (x.nh + x.ns), `집·가게 ${x.nh + x.ns}곳 × 100만원 추정. 하루 버리는 물이 적으면 안 낼 수도 있고, 음식점이면 크게 늘어. 하수과에 확인`, 'civil'] : s.sewer === '공공하수도' && ['sewer', '하수도 원인자부담금', 2e6, '하루 버리는 물 양으로 계산. 지자체 단가 차이가 커서 추정. 면제인 곳도 있어', 'civil']
    ]),
    make('insurance', '보험', 'indirect', [
      ['sanjae', '산재보험', ins * .0356, `직접비 ${won(direct)}원 × 노무비율 27% × 3.56%(출퇴근재해 0.06% 포함)`, 'permit', { sure: true }],
      self && gross <= 100 ? ['goyong', '고용보험', 0, `연면적 ${won(gross)}㎡ 직영이라 0원. 100㎡ 이하를 건축주가 직접 지으면 고용보험은 빠져. 산재보험은 그대로`, 'permit', { sure: true }]
        : ['goyong', '고용보험', ins * .0205, `노무비 × 2.05% 가정. ${self ? '100㎡를 넘는 직영이라 내야 해' : '업체가 지으면 크기와 상관없이 내'}. 요율은 근로복지공단에 확인`, 'permit'],
      ['car', '공사보험(화재·붕괴·남의 피해)', Math.max(4e5, direct * .003), '직접비 0.3%, 최소 40만원. 추정', 'site']
    ]),
    make('manage', self ? '현장관리' : '시공사 관리비·이윤', 'indirect', self ? [
      ['manager', '현장관리인 선임', 3e6, '200㎡ 이하 직영이면 건축분야 건설기술인 1명을 지정해야 해(건축법 제24조). 추정', 'site', V],
      ['running', '식대·간식·소모품·기름값', 7e5 * months, `공사 ${months}개월 × 70만원. 추정`, 'frame'],
      ['tools', '공구 구입·대여', 12e5, '추정', 'site', V]
    ] : [x && o.taxed < 1 && ['ohp-free', '일반관리비·이윤(부가세 면제 몫)', direct * (+o.ohp || 0) / 100 * (1 - o.taxed), `직접비의 ${o.ohp}% 중 85㎡ 이하 집이 차지하는 ${Math.round((1 - o.taxed) * 100)}%`, 'frame'],
      x ? o.taxed > 0 && ['ohp', `일반관리비·이윤${o.taxed < 1 ? '(과세 몫)' : ''}`, direct * (+o.ohp || 0) / 100 * o.taxed, `직접비의 ${o.ohp}% 중 가게와 큰 집이 차지하는 ${Math.round(o.taxed * 100)}%. 종합건설사 견적으로 바꿔`, 'frame', V] : ['ohp', '일반관리비·이윤', direct * (+o.ohp || 0) / 100, `직접비의 ${o.ohp}%. 보통 10~20%로 부르지만 공식 기준은 아니야`, 'frame', { vat: !o.small }],
      ['running', '건축주 교통비·검수비', 2e5 * months, `공사 ${months}개월 × 20만원. 추정`, 'frame']])
  ].filter(Boolean);
  const indirect = sum(soft, g => g.amount), base = direct + indirect;

  /* 세금 */
  const vatMat = material * .1, vatLabor = labor * laborVat, vatSoft = sum(soft, g => sum(g.items, i => i.vat ? i.amount * .1 : 0)), vat = Math.round(vatMat + vatLabor + vatSoft);
  const acq = base * .028, relief = !x && o.rural && gross <= 150 ? Math.min(28e5, acq) : 0, bond = Math.floor((x ? sum(x.homes, u => u.area * bondRate(u.area, o.limit)) + x.shopArea * 1300 : gross * bondRate(gross, o.limit)) / 1e4) * 1e4;
  // 부가세는 다른 줄에서 저절로 나오는 값이라 직접 고칠 수 없다(고치면 묶음별 합계와 어긋남)
  const vatGroup = { id: 'vat', name: '부가세', kind: 'tax', amount: vat, withVat: 0, items: [
    { id: 'vat-mat', name: '자재 부가세', amount: Math.round(vatMat), basis: `자재 ${won(material)}원 × 10%`, stage: 'frame', sure: true, fixed: true },
    { id: 'vat-labor', name: '시공 부가세', amount: Math.round(vatLabor), basis: self ? `시공비 중 세금계산서 받는 몫 ${o.invoice}%에만 10%. 하루 품삯(일용 노무비)엔 부가세가 없어` : x ? o.taxed ? `가게${o.big ? `와 ${o.limit}㎡ 넘는 집 ${o.big}채` : ''} 몫 ${Math.round(o.taxed * 100)}%에만 10%. 면적 비율 어림이라 세무사에게 확인` : `집이 모두 ${o.limit}㎡ 이하라 등록 건설업자가 지으면 면제` : o.small ? `연면적이 ${o.limit}㎡ 이하라 등록 건설업자면 면제. 미등록 업체면 10%가 붙어` : '시공비 × 10%', stage: 'frame', fixed: true },
    { id: 'vat-soft', name: '설계·부담금 등 부가세', amount: vat - Math.round(vatMat) - Math.round(vatLabor), basis: '설계, 감리, 조사처럼 업체가 청구하는 간접비의 10%', stage: 'prep', fixed: true }] };
  if (live) groups.push(vatGroup);
  const tax = live ? make('tax', '취득세·등기', 'tax', [
    ['acq', '취득세', acq - relief, `공사비+간접비 ${won(base)}원 × 2.8%${x ? '. 새로 지으면 집도 가게도 같은 세율' : ''}${relief ? ` - 농촌주택 감면 ${won(relief)}원` : ''}. 사용승인 뒤 60일 안. 계산서 없는 돈은 시가표준액으로 볼 수 있어`, 'approval', { sure: true }],
    ['edu', '지방교육세', base * .0016, '계산 바탕 × 0.16%', 'approval', { sure: true }],
    ['rural', '농어촌특별세', x ? base * .002 * o.taxed : o.small ? 0 : base * .002, x && o.taxed ? `가게${o.big ? `와 ${o.limit}㎡ 넘는 집` : ''} 몫 ${Math.round(o.taxed * 100)}%에만 0.2%. 나누는 법은 세무과에 확인` : x ? `집이 모두 ${o.limit}㎡ 이하라 0원으로 봄. 세무과에 확인` : o.small ? `${o.limit}㎡ 이하라 0원으로 봄. 세무과에 확인` : `연면적 ${won(gross)}㎡, 기준 ${o.limit}㎡ 초과라 0.2%${o.region ? '' : '. 주소를 몰라 수도권으로 계산'}`, 'approval'],
    convert && ['jimok', '지목변경 취득세', Math.max(0, publicPrice * .5 * area * .022), `집터가 되면서 오른 공시지가 차액 × 2.2%. ${guess}오름폭 50%로 가정, 확인 필요`, 'approval'],
    ['bond', '국민주택채권 즉시 팔 때 손해', bond * .15, bond ? `${won(bond)}원어치 사서 바로 팔 때 15% 손해 가정. 할인율은 매일 바뀜${x?.ns ? '. 가게 몫은 ㎡당 1,300원으로 봤고 확인 필요' : ''}` : `${o.limit}㎡ 이하라 매입 없음`, 'permit'],
    x?.joint ? ['reg', '집마다 나누는 등기(구분등기)', 45e4 + 15e4 * (x.nh + x.ns), `집·가게 ${x.nh + x.ns}칸을 하나씩 등기. 추정`, 'approval'] : ['reg', '보존등기(법무사·수수료)', 45e4, '혼자 하면 수수료만 내. 추정', 'approval']
  ]) : { amount: 0 };
  const taxes = vat + tax.amount, before = direct + indirect + taxes, contingency = Math.round(before * o.contingency / 100);
  if (live) groups.push({ id: 'reserve', name: '예비비', kind: 'reserve', amount: contingency, withVat: contingency, items: [{ id: 'reserve', name: '예상 못 한 돈', amount: contingency, basis: `앞의 합계 × ${o.contingency}%`, stage: '', fixed: true }] });
  const total = before + contingency, landPrice = (s.landPricePerM2 || 0) * area, landRate = FARM.includes(s.landCategory) ? .034 : .046, landTax = landPrice * landRate;
  return { groups, direct, material, labor, laborVat, indirect, taxes, vat, contingency, total, perPyeong: py ? total / py : 0, buildPerPyeong: py ? direct / py : 0, months, liftYear: lift ? liftYear() : 0, ...(x ? { units: unitCost(x, total, direct) } : {}),
    land: { price: landPrice, tax: landTax, rate: landRate, total: landPrice + landTax }, options: o };
}

/** 집마다 얼마, 가게 1㎡에 얼마: 총액을 집·가게 바닥면적 비율로 나눈 값(공용은 비율대로 나눠 가짐) */
function unitCost(x, total, direct) {
  const own = x.homeArea + x.shopArea, perM2 = own ? total / own : 0; return { homes: x.nh, shops: x.ns, homeArea: x.homeArea, shopArea: x.shopArea, perM2, perHome: x.nh ? perM2 * x.homeArea / x.nh : 0, perShop: x.ns ? perM2 * x.shopArea / x.ns : 0, shopPyeong: x.ns ? perM2 * PYEONG : 0, direct };
}

/** 직영과 도급을 같은 물량으로 비교 */
export function compareModes(project, d, boq) {
  const run = mode => { const o = costOptions(project, d, { mode }); return computeCost(project, d, boq, { mode, contingency: project.ext?.budget?.contingency ?? (mode === '직영' ? 15 : 10) , selfOk: o.selfOk }); };
  return { contract: run('도급'), self: costOptions(project, d).selfOk ? run('직영') : null };
}
