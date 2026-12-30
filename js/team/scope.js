// 공종(일 묶음)별 견적 범위. 순수 함수. 물량표 품목을 업체가 부르는 단위로 다시 묶는다.
import { computeBOQ, applyPrices } from '../engine/boq.js';
import { computeCost } from '../engine/cost.js';

const at = (stage, re) => i => i.stage === stage && (!re || re.test(i.id));
/** S(키, 이름, 고르는 함수) = 기준가가 나오는 줄 / X(키, 이름, 설명) = 금액은 모르지만 꼭 물어볼 줄. 앞줄이 먼저 가져간다 */
const S = (k, name, match) => ({ k, name, match }), X = (k, name, why) => ({ k, name, why });

export const TRADES = [
  { id: 'all', name: '집 전체(도급)', reg: true, items: [] },
  { id: 'temp', name: '가설·비계', reg: true, items: [
    S('scaf', '비계(작업 발판)·안전망', at('site', /^tmp-(scaffold|net)/)), S('fence', '울타리·출입문·안내판', at('site', /^tmp-(fence|gate|sign)/)), S('util', '임시 전기·물', at('site', /^tmp-(power|water)/)),
    S('room', '화장실·컨테이너', at('site', /^tmp-(toilet|container)/)), S('waste', '폐기물 처리', at('site', /^tmp-waste/)), S('safe', '안전용품·소화기·덮개', at('site', /^tmp-/)), X('move', '비계 해체와 연장 비용', '공사가 늦어지면 하루나 한 달에 얼마가 붙는지') ] },
  { id: 'earth', name: '터파기·기초', reg: true, items: [
    S('layout', '집 자리 표시(규준틀)', at('site', /^earth-layout/)), S('dig', '터파기', at('site', /^earth-dig/)), S('haul', '남은 흙 반출', at('site', /^earth-haul/)), S('back', '되메우기·다짐', at('site', /^earth-back/)),
    S('sub', '잡석·버림콘크리트·방습비닐', at('foundation', /^(gravel|lean|foundation-pe)/)), S('form', '거푸집·양생', at('foundation', /^fnd-(form|cure)/)), S('rebar', '철근', at('foundation', /^fnd-(rebar|spacer|wire)/)),
    S('pump', '펌프카', at('foundation', /^fnd-pump/)), S('sleeve', '배관 구멍(슬리브)', at('foundation', /^fnd-sleeve/)), S('side', '옆면 방수·단열·흰개미 방지', at('foundation', /^fnd-(waterproof|xps|termite)/)), S('liftdig', '엘리베이터 피트 터파기', at('site', /^lift-dig/)), S('lift', '엘리베이터 피트 콘크리트·방수', at('foundation', /^lift-/)), S('conc', '레미콘', at('foundation')),
    X('rock', '바위가 나왔을 때 값', '㎥당 얼마인지 미리 적어 둬야 해'), X('winter', '추울 때 보온 양생', '겨울이면 덮개와 열풍기 값이 따로 붙어') ] },
  { id: 'frame', name: '골조', reg: true, items: [
    S('crane', '크레인·펌프카', at('frame', /(crane|pump)$/)), S('hard', '앵커·철물·못', at('frame', /^[wsc]-(anchor|holddown|strap|hanger|nail|screw|tie|zinc|brace$)/)), S('osb', '벽·바닥 합판', at('frame', /osb|subadh/)), S('stair', '계단 골조', at('frame', /^stair/)),
    S('test', '콘크리트 강도시험', at('frame', /^c-test/)), S('gw', '층간 흡음재', at('frame', /floorgw/)), S('insert', '콘크리트에 묻는 전선관·지수재', at('frame', /^c-(insert|waterstop)/)), S('high', '높은 집 구조 보강', at('frame', /^str-high/)), S('shaft', '엘리베이터 승강로', at('frame', /^lift-/)), S('body', '벽·바닥 뼈대', at('frame')),
    S('roof', '지붕 뼈대·합판', at('roof', /^(r-(rafter|ridge$|ridge-|ceil|tie|osb|clip|fascia)|rf-(joist|osb|parapet))/)), X('rain', '공사 중 비 가림', '골조가 젖으면 뒤틀리고 곰팡이가 펴'), X('fix', '검측에서 틀리면 다시 하는 비용', '업체 부담이라고 적어 둬') ] },
  { id: 'roof', name: '지붕', reg: true, items: [
    S('under', '방수시트', at('roof', /^(r-(under|ice)|rf-membrane)/)), S('flash', '후레싱(빗물막이 철판)·용마루 마감', at('roof', /^(r-(flash|ridgecap)|rf-coping)/)), S('gutter', '물받이·홈통·배수구', at('roof', /^(r-(gutter|down)|rf-(drain|down))/)),
    S('vent', '통기 쫄대·통기구', at('roof', /^r-(batten|vent)/)), S('soffit', '처마 밑판', at('roof', /^r-soffit/)), S('tower', '지붕 위 승강로', at('roof', /^lift-/)), S('finish', '지붕 마감재·바탕 고름', at('roof', /^(r-(finish|screed)|rf-taper)/)), X('pen', '굴뚝·배관 둘레 방수', '비가 제일 많이 새는 곳') ] },
  { id: 'ext', name: '외장·바깥 단열', reg: true, items: [
    S('eps', '바깥 단열재·앙카', at('insul', /^ins-(wall-eps|fix)/)), S('wrb', '투습방수지·테이프', at('insul', /^ins-wrb/)), S('batten', '통기 쫄대·벌레막이', at('exterior', /^ext-(batten|bug|base)/)), S('caulk', '코킹·모서리 마감', at('exterior', /^ext-(caulk|corner)/)),
    S('paint', '외부 도장', at('exterior', /^ext-paint/)), S('clad', '외장재', at('exterior')), X('scaf', '비계 사용', '우리 비계를 쓰는지, 업체가 따로 가져오는지'), X('joint', '창 둘레 물끊기', '창호 업체와 서로 미루는 곳') ] },
  { id: 'window', name: '창호·현관문', reg: true, items: [
    S('door', '현관문·도어록', at('window', /^(extdoor|doorlock)/)), S('screen', '방충망', at('window', /^win-screen/)), S('seal', '우레탄폼·기밀·방수 테이프', at('window', /^win-(foam|tape|inner)/)), S('caulk', '코킹·물끊기', at('window', /^win-(caulk|sill)/)), S('win', '창', at('window')),
    X('lift', '큰 창 올리는 장비', '유리가 100kg을 넘으면 성인 둘로는 못 들어'), X('cert', '열관류율 성적서', '사용승인 때 필요해. 창 이름과 두께가 같아야 해') ] },
  { id: 'elec', name: '전기·통신', reg: 'elec', items: [
    S('service', '한전 인입·계량기함', at('mep', /^el-service/)), S('lift', '엘리베이터 전용 전기', at('mep', /^lift-/)), S('panel', '분전반·차단기·접지', at('mep', /^el-(panel|breaker|ground)/)), S('light', '조명기구', at('mep', /^el-light/)), S('out', '콘센트·스위치', at('mep', /^el-(outlet|switch|box)/)), S('lan', '인터넷·TV 선', at('mep', /^el-lan/)), S('smoke', '화재감지기', at('mep', /^el-smoke/)), S('wire', '전선·전선관', at('mep', /^el-(cd|wire)/)),
    X('kepco', '한전 신청·사용전점검 대행', '신청은 등록 전기공사업체가 해'), X('add', '콘센트 1개 더할 때 값', '공사 중에 꼭 늘어나') ] },
  { id: 'lift', name: '엘리베이터', reg: true, items: [
    S('car', '본체·설치', at('interior', /^lift-machine/)), S('trim', '승강장 문 둘레 마감', at('interior', /^lift-trim/)), X('insp', '설치신고·설치검사 대행', '합격 전에는 못 타. 검사비를 누가 내는지 적어'), X('care', '첫해 점검과 고장 출동', '점검은 해마다 계속 나가는 돈이야') ] },
  { id: 'plumb', name: '수도·난방·환기', reg: true, items: [
    S('gas', '가스 배관·계량기', at('mep', /^ht-gas/)), S('boiler', '보일러·탱크·경보기', at('mep', /^ht-(boiler|tank|co)/)), S('heat', '바닥 난방 배관·분배기', at('mep', /^ht-/)), S('sup', '찬물·더운물 배관', at('mep', /^pl-(cold|hot|manifold|fit|insul)/)), S('drain', '하수 배관·배수구', at('mep', /^pl-/)), S('vent', '환풍기·환기장치', at('mep', /^el-(fan|erv)/)), S('ac', '에어컨 매립배관', at('mep', /^el-ac/)),
    X('press', '수압시험', '벽과 바닥을 덮기 전에. 사진을 받아') ] },
  { id: 'insul', name: '단열·석고·목공', reg: true, items: [
    S('vapor', '방습지·기밀테이프', at('insul', /^ins-(vapor|airtape|foam)/)), S('floor', '바닥 단열재', at('insul', /^ins-(floor|edge)/)), S('ins', '벽·지붕 속 단열재', at('insul', /^ins-(wall-gw|roof|baffle)/)), S('gyp', '석고보드·이음매', at('interior', /^dw-(wall|ceil|wet|screw|joint|plaster)/)), S('stick', '바탕 나무·본드', at('interior', /^dw-/)),
    S('door', '실내문·손잡이', at('finish', /^(indoor|door-handle)/)), S('mold', '몰딩·커튼박스', at('finish', /^fn-(molding|curtainbox)/)), S('stair', '계단판·난간', at('finish', /^stair/)), X('back', 'TV·선반·난간 자리 보강', '석고보드 뒤에 합판을 미리 넣어야 못이 박혀') ] },
  { id: 'wet', name: '미장·방수·타일·욕실', reg: true, items: [
    S('mortar', '방바닥 미장(방통)', at('interior', /^fl-/)), S('wp', '욕실 방수', at('interior', /^wp-/)), S('glue', '타일 접착제·줄눈·실리콘', at('finish', /^tl-(bond|grout|silicone)/)), S('ceil', '욕실 천장', at('finish', /^bath-ceil/)), S('tile', '타일', at('finish', /^tl-/)), S('san', '변기·세면대·수전', at('finish', /^sn-/)),
    X('flood', '물 채우기 시험', '타일 붙이기 전에. 하루 넘게 채워 두고 사진'), X('cut', '배수구·모서리 마감 방식', '모서리 마감재 값이 빠지는 일이 많아') ] },
  { id: 'finish', name: '도배·바닥', reg: true, items: [
    S('floor', '바닥재·접착제', at('finish', /^fn-floor/)), S('base', '걸레받이', at('finish', /^fn-base/)), S('paper', '도배·초배지', at('finish', /^fn-wall/)), S('clean', '입주 청소', at('finish', /^fn-clean/)), X('level', '바닥 수평 고르기', '방통이 울퉁불퉁하면 추가비가 붙어') ] },
  { id: 'furn', name: '주방·붙박이 가구', reg: false, items: [
    S('app', '후드·쿡탑·수전', at('finish', /^kc-(hood|cooktop|faucet)/)), S('sink', '싱크대·상부장', at('finish', /^kc-/)), S('fu', '신발장·붙박이장·시스템장', at('finish', /^fu-/)), X('top', '상판 재질과 이음새', '이름만 같고 두께가 다른 경우가 많아'), X('tail', '벽 틈 마감판', '실측 뒤 추가되는 단골 항목') ] },
  { id: 'civil', name: '정화조·마당', reg: true, items: [
    S('septic', '정화조·하수 연결', at('civil', /^cv-(septic|sewer)/)), S('water', '수도 인입·지하수', at('civil', /^cv-(water|well|pump)/)), S('drain', '빗물·오수 배관·맨홀', at('civil', /^cv-(pipe|manhole|trench)/)), S('retain', '옹벽', at('civil', /^cv-retain/)), S('fence', '담장·대문', at('civil', /^cv-(fence|gate|post)/)), S('green', '잔디·조경', at('civil', /^cv-lawn/)), S('pave', '포장·쇄석·외부등', at('civil')),
    X('report', '정화조 신고·준공검사 대행', '준공검사가 없으면 사용승인이 막혀') ] }
];
export const tradeOf = id => TRADES.find(t => t.id === id) || TRADES[0];
/** 물량표엔 있지만 시공업체 견적이 아닌 것(측량은 LX에 따로 신청) */
export const NOT_TRADE = ['earth-survey'];

const WHOLE_X = [X('perm', '설계비·감리비', '보통 따로야. 들어 있다고 하면 금액을 나눠 적어 달라고 해'), X('dues', '전기·수도·하수 부담금', '보통 건축주 부담. 누가 내는지 적어'), X('tail', '준공 청소·폐기물', '마지막에 서로 미루는 일'), X('extra', '추가공사 단가표', '벽 1m, 콘센트 1개, 창 1개 늘 때 값')];

/** 우리 물량으로 만든 공종별 기준가(부가세 별도). → {공종id:{total, material, labor, items:[{k,name,why,material,labor,rows}]}} */
export function baselines(project, d) {
  const boq = applyPrices(computeBOQ(project, d), project.ext?.materials?.prices), later = project.ext?.budget?.later || [], list = boq.filter(i => !later.includes(i.id)), out = {};
  for (const t of TRADES) {
    if (t.id === 'all') continue;
    const items = t.items.map(s => ({ k: s.k, name: s.name, why: s.why || '', free: !s.match, match: s.match, material: 0, labor: 0, rows: [] }));
    for (const i of list) { const hit = items.find(s => s.match?.(i)); if (hit) { hit.material += i.amount; hit.labor += i.laborAmount; hit.rows.push(i); } }
    out[t.id] = pack(items.filter(s => s.free || s.rows.length));
  }
  if (list.length) {
    const cost = computeCost(project, d, boq, { mode: '도급' }), items = cost.groups.filter(g => g.kind === 'direct').map(g => ({ k: g.id, name: g.name, why: '', free: false, material: g.material, labor: g.labor, rows: list.filter(i => i.stage === g.id) }));
    const line = (gid, iid, k, name) => { const v = cost.groups.find(g => g.id === gid)?.items.find(i => i.id === iid)?.amount || 0; if (v) items.push({ k, name, why: '', free: false, material: 0, labor: v, rows: [] }); };
    line('manage', 'ohp', 'ohp', '업체 관리비·이윤'); line('insurance', 'sanjae', 'sanjae', '산재보험료'); line('insurance', 'goyong', 'goyong', '고용보험료');
    out.all = pack([...items, ...WHOLE_X.map(x => ({ ...x, free: true, material: 0, labor: 0, rows: [] }))]);
  } else out.all = pack([]);
  return out;
}
const pack = items => ({ items: items.map(({ match, ...i }) => i), material: items.reduce((s, i) => s + i.material, 0), labor: items.reduce((s, i) => s + i.labor, 0), get total() { return this.material + this.labor; } });
