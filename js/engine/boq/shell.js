// 가설·토공·기초, 골조, 지붕 물량. m=measure() 결과, add=품목 등록 함수(boq.js)
import { num } from '../boq.js';
import { systemLayers } from '../../core/model.js';
import { members } from '../structure.js';
import { rigOf } from './lift.js';
import { anchorCount } from '../../drawings/sys/struct-calc.js';
const L = 0.406; // 스터드·장선·서까래 기본 간격(16인치)
const sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
const BAR = { D10: 0.56, D13: 0.995, D16: 1.56 }; // 이형철근 단위무게 kg/m (KS D 3504)
export const FLOOR_BUILDUP = 0.13; // 기초판 윗면 → 1층 마감바닥: 단열재 70+방통 50+마감 10. 도면(D-101, A-403)과 같은 값
export const UNDER_SLAB = 0.1; // 기초판 밑 단열재 두께. D-101과 같은 값
// 뼈대 시공비 보정. 공정표의 골조 13일×4명×30만원(목공 하루 품 30만~45만원, 검색 자료 2026-12-30)이 약 1,560만원인데 품목별 합이 그 절반이라 맞춤. 추정
const CREW = 1.8, crew = add => (id, s, g, n, sp, u, q, o = {}) => add(id, s, g, n, sp, u, q, { ...o, labor: Math.round((o.labor || 0) * CREW / 100) * 100 });
const SIZE = ['2x6', '2x8', '2x10', '2x12'];
/** 구조 화면(engine/structure.js)의 부재표. 장선·헤더 규격은 이 값이 유일한 기준 */
const partsOf = m => m.parts ||= members(m.project, m.d);
/** 그 종류 장선 중 제일 큰 규격 → {size, fits, span, sp(간격 m), at(간격 mm)} */
const joistOf = (m, kind) => { const M = partsOf(m), l = M.spans.filter(s => s.kind === kind), i = Math.max(0, ...l.map(s => SIZE.indexOf(s.size))), at = M.opts.spacing; return { size: SIZE[i], fits: l.every(s => s.fits), span: Math.max(0, ...l.map(s => s.span)) / 1000, sp: at / 1000, at }; };
/** 공사 기간 어림(개월). boq는 공정표를 부를 수 없어 engine/schedule.js summarize().buildDays 를 견본 14채×구조 4가지×착공 6번 평균에 맞춘 식. 오차 약 0.5개월 */
const buildMonths = m => m.cx ? cxMonths(m) : (m.heavy ? (m.rc ? 4.7 + m.gross / 85 : 5 + m.gross / 80) + (m.n > 1 ? 0.8 : 0) : 3.9 + m.gross / 75) + Math.max(0, m.n - 2) * (m.rc ? 0.65 : m.brick ? 0.85 : 0.6); // 3층부터는 층마다 더 걸린다(5층까지 맞춰 봄)
/** 집이 여럿이거나 가게가 있는 건물: 공정표 견본(4구조×9채)에 맞춘 어림 */
const cxMonths = m => (m.rc ? 5.8 + .66 * m.n : m.brick ? 5 + 1.29 * m.n : 5.2 + .42 * m.n) + .0044 * m.gross + (m.cx.nh ? 1.04 : 0);

/** 기초 형상과 콘크리트량. 단위 m, ㎥ */
export function foundationGeom(m) {
  const f = m.F, thick = (f.thick || 300) / 1000, top = f.height / 1000 - FLOOR_BUILDUP, depth = f.depth / 1000, strip = /줄/.test(f.type), indep = /독립/.test(f.type);
  const slabT = strip ? 0.15 : indep ? 0.2 : thick, ribH = Math.max(0, depth + top - slabT); // 둘레 동결선 벽: 기초판 밑 → 동결심도
  const wide = strip && m.brick; // 조적은 겉벽돌까지 받쳐서 벽 430, 기초판 730(D-101, S-301)
  const slab = m.slabOut * slabT, ribW = strip ? wide ? 0.43 : 0.2 : 0.45, footW = strip || indep ? wide ? 0.73 : 0.6 : 0, footT = strip || indep ? 0.25 : 0;
  const ribLen = m.P + (strip ? m.q.intLen / m.n / 2 : 0), rib = ribLen * (ribW * Math.max(0, ribH - footT) + footW * footT);
  const bottom = top - slabT - UNDER_SLAB - 0.05 - 0.2; // 단열재 10cm, 버림 5cm, 잡석 20cm 밑면(GL 기준, 아래가 −)
  const over = m.outset(0.5), dig1 = over * Math.max(0.15, -bottom), trenchH = Math.max(0, depth + 0.25 + Math.min(0, bottom)), dig2 = ribLen * ((footW || ribW) + 0.7) * trenchH;
  return { thick, slabT, slab, ribH, ribW, ribLen, rib, footW, footT, conc: slab + rib, strip, over, bottom, trenchH, dig1, dig2, dig: dig1 + dig2, top };
}

export function groundItems(m, add) {
  const { P, A, q, gross } = m, g = foundationGeom(m), S = 'site', B = 'foundation', work = buildMonths(m), months = Math.ceil(work), eave = m.d.areas.eaveHeight / 1000;
  const siteP = sum(m.d.edges, e => e.len) / 1000, Ps = m.scafP || P, scaf = (Ps + 4 * 1.5) * (eave + 1), rig = rigOf(m.n), days = Math.max(2, Math.ceil(g.dig / 120) + 1);
  // 가설
  const T = '가설';
  add('tmp-fence', S, T, '가설 울타리', 'EGI 휀스 H1.8m, 기둥·버팀 포함', 'm', siteP, { price: 14000, labor: 9000, where: '가설재 임대', lead: 3, tip: '도로 쪽만 먼저 쳐도 되는지 착공 전에 확인. 중고나 임대가 싸다.', f: `대지 둘레 ${num(siteP)}m` });
  add('tmp-gate', S, T, '공사장 출입문', '폭 4m 접이식', '개', 1, { price: 350000, labor: 100000, where: '가설재 임대', lead: 3, tip: '레미콘차(폭 2.5m)가 들어올 폭인지 먼저 재.' });
  add('tmp-sign', S, T, '공사 안내 표지판', '착공신고 내용 기재', '개', 1, { price: 60000, where: '온라인', lead: 4, tip: '건축주·시공자·허가번호를 적어 도로에서 보이게 세운다.' });
  add('tmp-power', S, T, '임시 전기 신청·가설 분전함', '5kW, 누전차단기 포함', '식', 1, { price: 750000, labor: 300000, where: '전기공사업체', lead: 14, tip: '한전 신청이 먼저. 전기공사업 면허업체가 접수한다.' });
  add('tmp-water', S, T, '임시 수도·물통', '1톤 물탱크+호스 50m', '식', 1, { price: 260000, labor: 100000, where: '철물점', lead: 3, tip: '겨울이면 물통이 언다. 보온재로 감싸.' });
  add('tmp-toilet', S, T, '이동식 화장실 임대', '1칸', '월', months, { price: 150000, where: '가설재 임대', lead: 3, f: `공사 약 ${num(work)}개월, 달 단위로 빌려 ${months}개월` });
  add('tmp-container', S, T, '컨테이너 창고·휴게실 임대', '3×6m', '월', months, { price: 170000, where: '가설재 임대', lead: 5, tip: '공구와 석고보드는 비 맞으면 끝. 잠기는 창고가 필요하다.', f: `공사 약 ${num(work)}개월, 달 단위로 빌려 ${months}개월` });
  add('tmp-scaffold', S, T, '외부 비계', `시스템비계, 발판·난간 포함(${rig.scaf}개월)`, '㎡', scaf, { price: 9500 + 2400 * rig.high, labor: 11000 + 1500 * rig.high, where: '가설재 임대', lead: 7, tip: '강관을 직접 엮지 말고 시스템비계로. 추락이 집짓기 사망사고 1순위.', f: `(둘레 ${num(Ps)}m+모서리 여유 6m)×(처마 ${num(eave)}m+난간 1m)=${num(scaf)}㎡` });
  add('tmp-net', S, T, '추락방지망·분진망', '비계 바깥쪽', '㎡', scaf, { waste: 5, per: 100, ou: '롤', price: 65000, where: '가설재 임대', lead: 4, f: `비계 면적 ${num(scaf)}㎡` });
  add('tmp-safety', S, T, '안전모·안전대·안전화·장갑', '1인 1세트', '세트', 6, { price: 120000, where: '온라인', lead: 3, tip: 'KCS 안전인증 표시 확인.', f: '동시 작업 6명 기준' });
  add('tmp-fire', S, T, '공사용 소화기', 'ABC 3.3kg', '개', 2 + m.n, { price: 32000, where: '온라인', lead: 3, f: `층마다 1개+창고·가스 옆 2개=${2 + m.n}개` });
  add('tmp-tarp', S, T, '자재 덮개(방수포)', '5.4×7.2m', '장', 4 + 2 * m.n, { price: 28000, where: '철물점', lead: 1, tip: '구조목과 단열재는 도착한 날 바로 덮어.', f: `자재 더미 4곳+층당 2장` });
  add('tmp-waste', S, T, '건설폐기물 처리', '혼합폐기물 5톤차', '대', Math.max(3, gross * (m.heavy ? 0.055 : 0.045)), { price: 480000, where: '폐기물업체', lead: 3, tip: '허가받은 업체만. 태우거나 묻으면 처벌 대상.', f: `연면적 ${num(gross)}㎡×${m.heavy ? 0.055 : 0.045}대/㎡(최소 3대)` });
  // 토공
  const E = '토공', back = Math.max(0, g.dig2 - g.ribLen * (g.ribW * Math.max(0, g.trenchH - 0.25 - g.footT) + g.footW * g.footT + ((g.footW || g.ribW) + 0.2) * 0.25) + Math.max(0, (g.over - m.slabOut) * Math.max(0.15, -g.bottom))), out = Math.max(0, g.dig - back) * 1.25;
  add('earth-survey', S, E, '경계복원·현황 측량', '한국국토정보공사(LX)', '회', 2, { price: 650000, where: '한국국토정보공사', lead: 14, tip: '터파기 전 경계복원, 준공 전 현황측량. 수수료는 땅 크기·공시지가로 달라짐.', f: '경계복원 1회+준공 현황 1회' });
  add('earth-layout', S, E, '규준틀·먹줄·말뚝', '각목 30×60, 수평실', '식', 1, { price: 130000, labor: 350000, where: '철물점', lead: 1, tip: '대각선 두 개 길이가 같으면 직각이다.' });
  add('earth-dig', S, E, '터파기(굴착기 임대)', '0.6㎥급, 기사 포함', '일', days, { price: 700000, where: '중기업체', lead: 4, tip: '동결심도(겨울에 땅이 어는 깊이)까지 파야 기초가 안 들린다.', f: `터파기 ${num(g.dig)}㎥(전면 ${num(g.over)}㎡×${num(Math.max(0.15, -g.bottom), 2)}m+둘레 도랑 ${num(g.ribLen)}m×${num((g.footW || g.ribW) + 0.7)}m×${num(g.trenchH, 2)}m)÷120㎥/일+마무리 1일` });
  add('earth-haul', S, E, '잔토 반출', '15톤 덤프', '㎥', out, { per: 10, ou: '대', price: 200000, where: '중기업체', lead: 3, tip: '마당 높이는 데 쓰면 반출비가 준다. 사토장 거리 따라 값이 두 배까지 차이.', f: `(터파기 ${num(g.dig)}−되메우기 ${num(back)})×부풀음 1.25=${num(out)}㎥` });
  add('earth-back', S, E, '되메우기·다짐', '콤팩터 임대 포함', '㎥', back, { price: 9000, labor: 14000, where: '중기업체', lead: 2, tip: '30cm씩 나눠 다져. 한 번에 메우면 마당이 꺼진다.', f: `도랑·여유 폭 되메우기 ${num(back)}㎥` });
  const rw = g.footW || g.ribW, inner = Math.max(0, m.slabOut - g.ribLen * g.ribW), trench = g.ribLen * (rw + 0.2); // 둘레 도랑 자리는 기초판 밑과 겹치지 않게 따로 센다
  const gravel = (inner + trench) * 0.2;
  add('gravel', B, '기초', '잡석·쇄석', '40mm, 두께 20cm 다짐', '㎥', gravel, { waste: 4, price: 32000, labor: 15000, where: '골재상', lead: 2, tip: '깔고 콤팩터로 세 번 이상 다져.', f: `(기초판 안쪽 ${num(inner)}㎡+도랑 바닥 ${num(trench)}㎡)×0.2m=${num(gravel)}㎥` });
  add('foundation-pe', B, '기초', '방습 비닐', 'PE 0.2mm 2겹', '㎡', m.outset(0.2) * 2, { waste: 15, per: 180, ou: '롤', price: 85000, labor: 700, lead: 1, tip: '땅 습기를 막는 비닐. 30cm 이상 겹치고 테이프로 붙여.', f: `${num(m.outset(0.2))}㎡×2겹` });
  const lean = (inner + trench) * 0.05;
  add('lean-conc', B, '기초', '버림 콘크리트', '레미콘 25-18-80, 두께 5cm', '㎥', lean, { waste: 2, price: 108000, labor: 40000, where: '레미콘사', lead: 5, tip: '먹줄 놓을 깨끗한 바닥 만드는 콘크리트. 최소 출하량과 빈차 요금 확인.', f: `(기초판 안쪽 ${num(inner)}㎡+도랑 바닥 ${num(trench)}㎡)×0.05m=${num(lean)}㎥` });
  const D13 = m.slabOut * 20 * BAR.D13 / 1000 + g.ribLen * 6 * BAR.D13 / 1000, hoop = 2 * (g.ribH + g.ribW + 0.1), D10 = g.ribLen * 5 * hoop * BAR.D10 / 1000;
  add('fnd-rebar-d13', B, '기초', '이형철근 D13', 'SD400, 8m', '톤', D13 * 1.1, { waste: 3, per: 0.1, ou: '×100kg', price: 88000, labor: 420000, where: '철근상', lead: 4, tip: '가로세로 20cm 간격, 위아래 두 겹. 가공·조립 도면을 같이 줘. 최종 배근은 구조계산을 따라.', f: `기초판 ${num(m.slabOut)}㎡×(상·하 2겹×가로세로 2방향×5m/㎡)×0.995kg/m+둘레보강 ${num(g.ribLen)}m×6가닥=${num(D13, 2)}톤, 이음·정착 10%` });
  add('fnd-rebar-d10', B, '기초', '이형철근 D10', 'SD400, 띠철근 20cm 간격', '톤', D10 * 1.1, { waste: 3, per: 0.1, ou: '×100kg', price: 90000, labor: 450000, where: '철근상', lead: 4, f: `둘레 ${num(g.ribLen)}m×5개/m×${num(hoop, 2)}m×0.56kg/m=${num(D10, 2)}톤, 이음 10%` });
  add('fnd-spacer', B, '기초', '철근 받침·스페이서', '피복 8cm(흙 접함)·상부근 받침', '개', m.slabOut * 3, { waste: 5, per: 100, ou: '봉지', price: 16000, lead: 1, tip: '벽돌 조각으로 받치면 안 된다. 콘크리트용 전용품으로.', f: `기초판 ${num(m.slabOut)}㎡×3개/㎡` });
  add('fnd-wire', B, '기초', '결속선', '#20 반생, 25kg', 'kg', (D13 + D10) * 7, { waste: 5, per: 25, ou: '롤', price: 48000, where: '철물점', lead: 1, f: `철근 ${num(D13 + D10, 2)}톤×7kg/톤` });
  const form = m.P * g.slabT + g.ribLen * g.ribH * 2;
  add('fnd-form', B, '기초', '기초 거푸집', '유로폼 임대+박리제·핀', '㎡', form, { waste: 3, price: 13000, labor: 28000, where: '가설재 임대', lead: 4, tip: '반납 때 청소비·파손비를 따로 물린다. 사진 찍어둬.', f: `기초판 옆 ${num(m.P)}m×${num(g.slabT, 2)}m+동결선 벽 양면 ${num(g.ribLen)}m×${num(g.ribH, 2)}m×2=${num(form)}㎡` });
  add('fnd-conc', B, '기초', '기초 레미콘', '25-24-150', '㎥', g.conc, { waste: 1, price: 112000, labor: 28000, where: '레미콘사', lead: 5, tip: '굵은골재 25mm-강도 24MPa-슬럼프 150mm. 송장 숫자가 같은지 보고, 물 타면 돌려보내.', f: `기초판 ${num(m.slabOut)}㎡×${num(g.slabT, 2)}m=${num(g.slab)}㎥+둘레 동결선 벽 ${num(g.rib)}㎥=${num(g.conc)}㎥` });
  add('fnd-pump', B, '기초', '콘크리트 펌프카', '28~32m급', '회', g.strip ? 2 : 1, { price: 550000, where: '중기업체', lead: 5, tip: '전깃줄과 차 세울 자리(폭 6m)를 미리 확인.' });
  add('fnd-sleeve', B, '기초', '기초 관통 슬리브', 'PVC 100/125, 뚜껑', '개', m.wets.filter(r => r.fi === 0).length * 2 + 4, { price: 9000, labor: 12000, where: '배관자재상', lead: 1, tip: '타설 뒤에 뚫으면 철근이 끊긴다. 배관 도면으로 위치 확인.', f: `1층 물 쓰는 방 ${m.wets.filter(r => r.fi === 0).length}곳×2+수도·전기·통신·가스 4개` });
  add('fnd-cure', B, '기초', '양생포·비닐', '습윤 양생(물 뿌려 굳히기)', '㎡', m.slabOut, { waste: 10, per: 100, ou: '롤', price: 55000, lead: 1, f: `기초판 ${num(m.slabOut)}㎡` });
  add('fnd-termite', B, '기초', '방서망·흰개미 방지 처리', m.wood ? '토대 밑·관통부' : '관통부', 'm', m.P, { price: 5200, labor: 2500, where: '온라인', lead: 5, f: `기초 둘레 ${num(m.P)}m` });
  add('fnd-waterproof', B, '기초', '기초 옆면 방수', '아스팔트 도막 2회', '㎡', g.ribLen * (g.ribH + g.slabT), { waste: 5, per: 12, ou: '통(18L)', price: 52000, labor: 8000, lead: 2, f: `${num(g.ribLen)}m×${num(g.ribH + g.slabT, 2)}m, 2회 도포 12㎡/통` });
  // 외벽 바깥 단열을 기초 옆까지 이어 내린다. 두께·깊이는 D-101과 같은 규칙(외벽 단열과 같은 두께, 조적은 100까지)
  const sideT = Math.min(m.brick ? 100 : 200, systemLayers(m.sys, m.site.climate).find(l => /외단열|단열재/.test(l[0]))?.[1] || 50), sideH = g.top + Math.min(0.6, Math.max(0, m.F.depth / 1000 - g.footT));
  add('fnd-xps-side', B, '기초', '기초 옆면 단열재', `압출법 1호 이상 ${sideT}T`, '㎡', m.P * sideH, { waste: 10, per: 1.62, ou: '장(0.9×1.8)', price: sideT * 360, labor: 7000, where: '단열재상', lead: 4, tip: '아이소핑크(분홍 단열재)처럼 물 안 먹는 압출법으로.', f: `둘레 ${num(m.P)}m×높이 ${num(sideH, 2)}m(기초 윗면부터 땅 밑 ${num(sideH - g.top, 2)}m까지), 외벽 단열 ${sideT}mm를 이어 내림` });
}

// 원목 규격: [최대 필요길이 m, 자, 판매길이 m]
const LENS = [[2.44, 8, 2.44], [3.05, 10, 3.05], [3.66, 12, 3.66], [4.27, 14, 4.27], [4.88, 16, 4.88]];
const pick = len => LENS.find(l => l[0] >= len - 0.01) || LENS[4];
const LUM = { '2x4': 2450, '2x6': 3850, '2x8': 5300, '2x10': 7000, '2x12': 9200 }; // 원/m

export function frameItems(m, add) { (m.wood ? woodFrame : m.steel ? steelFrame : concreteFrame)(m, add); stairItems(m, add); }

/** 층별 외벽/내벽 길이와 스터드 실제 길이 */
function wallRuns(m) {
  return m.floors.map((f, i) => { const next = i < m.floors.length - 1, join = next ? 0.253 : 0, h = f.height / 1000 + (i ? 0 : FLOOR_BUILDUP) - join - 0.038 * (m.wood && !i ? 4 : 3); // 1층은 기초판 윗면부터라 바닥층 두께만큼 길다. 윗층 장선 235+바닥판 18mm, 밑 1·위 2겹 38×3(목구조 1층은 토대까지 4겹)
    const ext = sum(f.walls.filter(w => w.ext), w => w.len) / 1000, int = sum(f.walls.filter(w => !w.ext), w => w.len) / 1000, corner = sum(f.loops, l => l.length);
    return { f, h, ext, int, corner, eo: m.extOpen.filter(o => o.fi === f.index).length, io: m.opens.filter(o => !o.ext && o.fi === f.index).length, joints: f.walls.length }; });
}
const studs = (runs, k) => sum(runs, r => k === 'ext' ? Math.ceil(r.ext / L) + r.corner * 2 + r.eo * 2 : Math.ceil(r.int / L) + r.joints + r.io * 2);

function woodFrame(m, plain) {
  const add = crew(plain);
  const G = '목구조', S = 'frame', runs = wallRuns(m), hs = Math.max(...runs.map(r => r.h)), len = pick(hs), W = '목자재상', wood = (o = {}) => ({ where: W, lead: 5, waste: 5, ...o });
  const extN = studs(runs, 'ext'), intN = studs(runs, 'int'), ext = sum(runs, r => r.ext), int = sum(runs, r => r.int), eo = m.extOpen.length, io = m.opens.length - eo;
  const sill = m.P + runs[0].int;
  add('w-sill', S, G, '토대', '방부목 2x6(H3 이상)', 'm', sill, wood({ per: 3.66, ou: '본(12자)', price: 19500, labor: 4500, tip: '콘크리트에 닿는 첫 나무. 방부목이 아니면 썩는다.', f: `1층 외벽 ${num(m.P)}m+내벽 ${num(runs[0].int)}m` }));
  add('w-sillseal', S, G, '토대 밀봉재', '씰실러 폭 140', 'm', sill, wood({ waste: 10, per: 15, ou: '롤', price: 16000, labor: 500, tip: '기초와 나무 사이 틈을 막는 폼. 외풍의 절반이 여기서 들어온다.', f: `토대 ${num(sill)}m` }));
  add('w-anchor', S, G, '앵커볼트', 'M12×300 용융도금, 와셔 포함', '개', anchorCount(m.project, m.d), { waste: 5, price: 3600, labor: 4000, where: '철물점', lead: 3, tip: '밑에 나무가 2겹(토대+밑깔도리 76mm)이라 300mm. 타설 전에 위치 표시. 토대 끝에서 30cm 안에 하나씩. 간격은 구조도면 우선.', f: '1층 외벽·내력벽마다 양 끝 300mm 안쪽 1개씩+사이 1.2m 이하, 문 자리 제외. 기초 평면도 S-101의 점 개수' });
  const hold = m.corners1 * 2 + m.extOpen.filter(o => o.fi === 0 && o.w >= 1800).length * 2;
  add('w-holddown', S, G, '홀다운 철물', 'HTT/HDU급+M16 앵커', '개', hold, { price: 26000, labor: 12000, where: '목구조 철물 온라인', lead: 7, tip: '지진·태풍에 벽이 들리지 않게 잡는 쇠. 기초 타설 전에 앵커를 심어야 해서 제일 먼저 주문.', f: `모서리 ${m.corners1}곳×2+폭 1.8m 이상 개구부 ${(hold - m.corners1 * 2) / 2}곳×2` });
  add('w-stud-ext', S, G, '외벽 스터드', `구조목 2x6(38×140), ${len[1]}자`, '본', extN, wood({ price: Math.round(LUM['2x6'] * len[2] / 100) * 100, labor: 9500, tip: 'KD19(함수율 19% 이하) 도장 찍힌 구조재. 인테리어용 각재는 안 된다. 40cm 간격으로 세움.', f: `외벽 ${num(ext)}m÷0.406m+모서리 ${sum(runs, r => r.corner)}×2+개구부 ${eo}×2=${extN}본, 필요 길이 ${num(hs, 2)}m` }));
  add('w-plate-ext', S, G, '외벽 깔도리', '구조목 2x6, 밑 1·위 2겹', 'm', ext * 3, wood({ per: 3.66, ou: '본(12자)', price: 14100, labor: 1800, tip: '위 두 겹의 이음은 1.2m 이상 어긋나게.', f: `외벽 ${num(ext)}m×3줄(1층은 토대 위에 밑깔도리 한 겹 더)` }));
  add('w-stud-int', S, G, '내벽 스터드', `구조목 2x4(38×89), ${len[1]}자`, '본', intN, wood({ price: Math.round(LUM['2x4'] * len[2] / 100) * 100, labor: 7500, f: `내벽 ${num(int)}m÷0.406m+벽 만남 ${sum(runs, r => r.joints)}+개구부 ${io}×2=${intN}본` }));
  add('w-plate-int', S, G, '내벽 깔도리', '구조목 2x4', 'm', int * 3, wood({ per: 3.66, ou: '본(12자)', price: 9000, labor: 1500, f: `내벽 ${num(int)}m×3줄(1층은 토대 위에 밑깔도리 한 겹 더)` }));
  // 헤더: 구조 화면 부재표 그대로. 같은 나무끼리 묶는다(LVL은 높이별)
  const HD = new Map();
  partsOf(m).header.filter(o => o.w > 0).forEach(o => { const k = o.lvl ? 'lvl-' + o.d : o.size.split(' ')[0], ply = Math.round(o.b / (o.lvl ? 45 : 38)), q = HD.get(k) || HD.set(k, { lvl: o.lvl, d: o.d, l: 0, bad: 0, n: {} }).get(k); q.l += (o.w / 1000 + 0.1 + 0.076 * o.jack) * ply; q.n[ply] = (q.n[ply] || 0) + 1; if (!o.ok) q.bad++; });
  for (const [k, q] of [...HD].sort((x, y) => x[1].d - y[1].d)) { const ply = Object.keys(q.n).join('·') + '겹', f = `구조 화면 부재표: ${Object.entries(q.n).map(([p, c]) => `${p}겹 ${c}곳`).join(', ')}. (폭+양쪽 받침 18cm 안팎)×겹 수=${num(q.l)}m`;
    if (q.lvl) add('w-header-' + k, S, G, `큰 개구부 헤더 LVL ${q.d}`, `공학목재 LVL 45×${q.d} ${ply}, 구조계산 필요`, 'm', q.l, { waste: 5, price: Math.round(38 * q.d / 300) * 1000, labor: 14000, where: W, lead: 14, tip: `일반 구조목으로 못 버티는 구멍에 넣는 보.${q.bad ? ` ${q.bad}곳은 LVL로도 모자라. 폭을 줄이거나 철골 보로 바꿔.` : ''} 구조기술사 확인 필수.`, f });
    else add('w-header-' + k, S, G, `문·창 헤더 ${k}`, `구조목 ${k} ${ply}`, 'm', q.l, wood({ waste: 10, per: 3.66, ou: '본(12자)', price: Math.round(LUM[k] * 3.66 / 100) * 100, labor: 6500, tip: '창 위에서 무게를 양옆으로 넘기는 보. 어느 창이 몇 겹인지는 구조 화면 부재표를 봐.', f })); }
  const cr = sum(m.windows.filter(o => o.ext), o => o.w / 1000 + Math.ceil(o.w / 406) * o.sill / 1000);
  add('w-cripple', S, G, '창대·짧은 스터드', '구조목 2x6', 'm', cr, wood({ waste: 10, per: 3.66, ou: '본(12자)', price: 14100, labor: 2500, f: `창 ${m.windows.length}개의 창대 길이+창 아래 스터드=${num(cr)}m` }));
  const roofR = m.pitched.length ? m.q.gable : 0;
  add('w-gable', S, G, '박공벽 스터드', '구조목 2x6', 'm', roofR / L * 1.15, wood({ waste: 10, per: 3.66, ou: '본(12자)', price: 14100, labor: 3500, f: `삼각벽 ${num(roofR)}㎡÷0.406m×1.15` }));
  add('w-osb-wall', S, G, '외벽 OSB', '11.1mm 4×8자, 구조용(E1 이하)', '㎡', m.skin, { waste: 10, per: 2.977, ou: '장', price: 14500, labor: 5500, where: W, lead: 5, tip: '벽이 옆으로 안 밀리게 하는 판. 못 간격 가장자리 15cm·중간 30cm, 판 사이 3mm 틈.', f: `외벽(창 빼고 박공·모서리·밑단 더함) ${num(m.skin)}㎡` });
  if (m.upper.length) {
    const J = joistOf(m, 'floor'), jp = Math.round(LUM[J.size] * 4.27 / 100) * 100, jl = m.upperArea / J.sp * 1.08, rim = sum(m.upper, f => sum(f.loops, l => sum(l, (p) => { const q = l[(l.indexOf(p) + 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) / 1000; })));
    add('w-joist', S, G, '2층 이상 바닥 장선', `구조목 ${J.size} @${J.at}`, 'm', jl, wood({ per: 4.27, ou: '본(14자)', price: jp, labor: 4200, tip: `윗층 바닥을 받치는 나무. 가장 긴 받침 사이 ${num(J.span, 2)}m에 맞춘 예비 규격.${J.fits ? '' : ' 규격재로 안 되는 방이 있어. 보를 넣어.'} 구조 화면과 구조계산을 따라.`, f: `윗층 바닥 ${num(m.upperArea)}㎡÷${J.sp}m×끝단·겹침 1.08=${num(jl)}m` }));
    add('w-rim', S, G, '테두리 장선', `구조목 ${J.size}`, 'm', rim, wood({ per: 4.27, ou: '본(14자)', price: jp, labor: 4500, f: `윗층 둘레 ${num(rim)}m` }));
    add('w-osb-floor', S, G, '윗층 바닥판', 'OSB 18mm T&G 4×8자', '㎡', m.upperArea, { waste: 8, per: 2.977, ou: '장', price: 27500, labor: 5500, where: W, lead: 5, tip: '장선에 접착제 바르고 나사못. 삐걱거림을 막는다.', f: `윗층 바닥 ${num(m.upperArea)}㎡` });
    add('w-hanger', S, G, '장선 걸이 철물', `${J.size}용`, '개', Math.ceil(m.upperArea / J.sp / 4) * 2, { waste: 5, price: 3600, labor: 2500, where: '목구조 철물 온라인', lead: 6, f: `장선 약 ${Math.ceil(m.upperArea / J.sp / 4)}본×양끝 2개` });
    add('w-subadh', S, G, '바닥판 접착제', '우레탄 구조용 825ml', '㎡', m.upperArea, { per: 5, ou: '통', price: 12500, where: '온라인', lead: 3, f: `바닥 ${num(m.upperArea)}㎡÷5㎡/통` });
    add('w-floorgw', S, G, '층간 흡음재', '글라스울 R19', '㎡', m.upperArea, { waste: 5, per: 7.4, ou: '팩', price: 62000, labor: 2500, where: '단열재상', lead: 4, f: `윗층 바닥 ${num(m.upperArea)}㎡` });
  }
  const area = m.gross;
  add('w-post', S, G, '보 받침 기둥', '구조목 2x6 3겹 조립', 'm', m.opens.filter(o => o.w > 1800).length * 2 * hs, wood({ per: 3.66 / 3, ou: '본(12자)', price: 14100, labor: 3000, f: `폭 1.8m 넘는 개구부 ${m.opens.filter(o => o.w > 1800).length}곳×양쪽×${num(hs, 2)}m, 1본이 3겹 기둥 1.22m` }));
  add('w-nail-90', S, G, '골조못', '90mm 스크류 네일건용', '상자(2천발)', area / 28, { price: 58000, where: W, lead: 3, tip: '네일건 각도(21도/34도)와 맞는 못인지 확인.', f: `연면적 ${num(area)}㎡÷28㎡/상자` });
  add('w-nail-65', S, G, 'OSB못', '65mm 스크류 네일건용', '상자(3천발)', (m.skin + m.q.roofArea + m.upperArea) * 26 / 3000, { price: 47000, where: W, lead: 3, f: `판재 ${num(m.skin + m.q.roofArea + m.upperArea)}㎡×26발/㎡÷3,000` });
  add('w-screw', S, G, '구조용 나사못', '6×90~120mm', '상자(200개)', area / 45, { price: 42000, where: '목구조 철물 온라인', lead: 5, f: `연면적 ${num(area)}㎡÷45㎡` });
  add('w-strap', S, G, '띠쇠·꺾쇠 철물', '스트랩·L앵글', '개', Math.ceil(ext / 1.2) + 2 * eo, { price: 2400, labor: 1500, where: '목구조 철물 온라인', lead: 6, f: `외벽 ${num(ext)}m÷1.2m+개구부 ${eo}×2` });
  add('w-brace', S, G, '임시 버팀목', '구조목 2x4 재사용', 'm', ext * 1.2, wood({ waste: 0, per: 3.66, ou: '본(12자)', price: 9000, tip: '벽 세운 날 바람에 넘어가는 사고가 많다. 지붕 덮기 전까지 떼지 마.', f: `외벽 ${num(ext)}m×1.2` }));
  add('w-crane', S, G, '크레인·카고크레인', `${rigOf(m.n).crane[0]}, 기사 포함`, '일', m.n + 1, { price: rigOf(m.n).crane[1], where: '중기업체', lead: 5, f: `층마다 1일+지붕 1일` });
}

function steelFrame(m, plain) {
  const add = crew(plain);
  const G = '경량철골', S = 'frame', runs = wallRuns(m), ext = sum(runs, r => r.ext), int = sum(runs, r => r.int), hs = Math.max(...runs.map(r => r.h)), extN = studs(runs, 'ext'), intN = studs(runs, 'int');
  const o = { where: '스틸하우스 자재상', lead: 14, waste: 5 };
  add('s-stud-ext', S, G, '외벽 스틸 스터드', 'C140×40×10×1.0T 아연도금', 'm', extN * hs, { ...o, price: 5200, labor: 3200, tip: '아연도금량 Z275 확인. 공장 절단 주문이면 버리는 게 거의 없다.', f: `${extN}본×${num(hs, 2)}m (외벽 ${num(ext)}m÷0.406+모서리·개구부 보강)` });
  add('s-track-ext', S, G, '외벽 트랙', 'U142×1.0T', 'm', ext * 2, { ...o, price: 4600, labor: 2000, f: `외벽 ${num(ext)}m×위아래 2줄` });
  add('s-stud-int', S, G, '내벽 스틸 스터드', 'C90×1.0T', 'm', intN * hs, { ...o, price: 3500, labor: 2700, f: `${intN}본×${num(hs, 2)}m` });
  add('s-track-int', S, G, '내벽 트랙', 'U92×1.0T', 'm', int * 2, { ...o, price: 3100, labor: 1800, f: `내벽 ${num(int)}m×2줄` });
  const hd = sum(m.opens, x => (x.w / 1000 + 0.2) * 2);
  add('s-header', S, G, '개구부 헤더', 'C200×1.6T 2겹', 'm', hd, { ...o, price: 11500, labor: 6500, tip: '폭 2.7m 넘으면 H형강 보. 구조계산 필요.', f: `개구부 ${m.opens.length}곳 (폭+20cm)×2겹` });
  add('s-anchor', S, G, '세트앵커', 'M12', '개', anchorCount(m.project, m.d), { waste: 5, price: 2100, labor: 4000, where: '철물점', lead: 2, f: '1층 외벽·내력벽마다 양 끝 300mm 안쪽 1개씩+사이 1.2m 이하, 문 자리 제외. 기초 평면도 S-101의 점 개수' });
  add('s-holddown', S, G, '홀다운 철물', '스틸하우스용+M16', '개', m.corners1 * 2, { price: 29000, labor: 12000, where: '스틸하우스 자재상', lead: 10, f: `모서리 ${m.corners1}곳×2` });
  add('s-brace', S, G, '가새 띠강', '50×1.2T', 'm', ext * 1.6, { ...o, price: 1900, labor: 1200, f: `외벽 ${num(ext)}m×1.6` });
  add('s-osb-wall', S, G, '외벽 OSB', '11.1mm 4×8자', '㎡', m.skin, { waste: 10, per: 2.977, ou: '장', price: 14500, labor: 6000, where: '목자재상', lead: 5, f: `외벽(모서리·밑단 더함) ${num(m.skin)}㎡` });
  add('s-sealer', S, G, '바닥 트랙 밀봉재', '발포 폭 140', 'm', m.P + runs[0].int, { waste: 10, per: 15, ou: '롤', price: 16000, lead: 3, f: `1층 벽 ${num(m.P + runs[0].int)}m` });
  if (m.upper.length) {
    add('s-joist', S, G, '윗층 바닥 장선', 'C235×1.6T @406', 'm', m.upperArea / L * 1.08, { ...o, price: 12500, labor: 4200, f: `윗층 바닥 ${num(m.upperArea)}㎡÷0.406×1.08` });
    add('s-osb-floor', S, G, '윗층 바닥판', 'OSB 18mm T&G', '㎡', m.upperArea, { waste: 8, per: 2.977, ou: '장', price: 27500, labor: 6000, where: '목자재상', lead: 5, f: `윗층 바닥 ${num(m.upperArea)}㎡` });
    add('s-floorgw', S, G, '층간 흡음재', '글라스울 R19', '㎡', m.upperArea, { waste: 5, per: 7.4, ou: '팩', price: 62000, labor: 2500, where: '단열재상', lead: 4, f: `${num(m.upperArea)}㎡` });
  }
  add('s-screw', S, G, '육각·접시 스크류', '#10-16, 도금', '상자(1천개)', m.gross * 38 / 1000, { price: 34000, where: '스틸하우스 자재상', lead: 5, f: `연면적 ${num(m.gross)}㎡×38개` });
  add('s-screw-osb', S, G, 'OSB용 날개스크류', '#8×32', '상자(1천개)', (m.skin + m.upperArea + m.q.roofArea) * 20 / 1000, { price: 26000, where: '스틸하우스 자재상', lead: 5, f: `판재 면적×20개/㎡` });
  add('s-zinc', S, G, '아연 보수 스프레이', '절단면용', '통', m.gross / 15, { price: 9500, where: '철물점', lead: 1, tip: '자른 면은 바로 뿌려. 여기부터 녹슨다.' });
  add('s-grommet', S, G, '배선 구멍 고무링', '34mm', '개', m.gross * 2, { per: 100, ou: '봉지', price: 18000, where: '온라인', lead: 3, f: `연면적×2개/㎡` });
  add('s-crane', S, G, '크레인·카고크레인', rigOf(m.n).crane[0], '일', m.n + 1, { price: rigOf(m.n).crane[1], where: '중기업체', lead: 5, f: '층마다 1일+지붕 1일' });
}

function concreteFrame(m, add) {
  const G = m.rc ? '철근콘크리트' : '조적', S = 'frame', rc = m.rc, slabT = 0.21, ext = m.q.extWallNet + m.P * FLOOR_BUILDUP, C = '레미콘사';
  const upSlab = m.upperArea, roofSlab = sum(m.pitched, r => r.planArea * Math.hypot(1, r.pitch)) + m.flatArea, slabA = upSlab + roofSlab, extL = sum(m.floors, f => sum(f.walls.filter(w => w.ext), w => w.len)) / 1000;
  const vW = rc ? ext * 0.2 : extL * 0.2 * 0.3, vS = upSlab * slabT + roofSlab * 0.2, conc = vW + vS, stair = m.stairs * 1.8;
  const formW = rc ? ext * 2 : extL * 0.3 * 2, formS = slabA, d10 = rc ? ext * 20 * BAR.D10 / 1000 : extL * 5 * 1.0 * BAR.D10 / 1000, d13 = slabA * 20 * BAR.D13 / 1000 + (rc ? 0 : extL * 4 * BAR.D13 / 1000), d16 = sum(m.extOpen, o => 4 * (2 * (o.w + o.h) / 1000 + 1.2)) * BAR.D16 / 1000;
  add('c-conc', S, G, rc ? '골조 레미콘' : '슬래브·테두리보 레미콘', '25-24-150', '㎥', conc + stair, { waste: 1, price: 112000, labor: 30000, where: C, lead: 5, tip: '비 예보면 미뤄. 겨울엔 5도 밑이면 보온 양생.', f: `${rc ? `외벽 ${num(ext)}㎡×0.2m` : `테두리보 ${num(extL)}m×0.2×0.3m`}=${num(vW)}㎥+윗층 바닥 ${num(upSlab)}㎡×0.21m+지붕 ${num(roofSlab)}㎡×0.2m=${num(vS)}㎥${stair ? `+계단 ${num(stair)}㎥` : ''}` });
  add('c-rebar-d10', S, G, '골조 철근 D10', 'SD400', '톤', d10 * 1.1, { waste: 3, per: 0.1, ou: '×100kg', price: 90000, labor: 450000, where: '철근상', lead: 5, tip: '배근은 구조계산서가 최종.', f: rc ? `외벽 ${num(ext)}㎡×20m/㎡×0.56kg/m, 이음 10%` : `테두리보 띠철근 ${num(extL)}m×5개×0.56kg, 이음 10%` });
  add('c-rebar-d13', S, G, '골조 철근 D13', 'SD400', '톤', d13 * 1.1, { waste: 3, per: 0.1, ou: '×100kg', price: 88000, labor: 420000, where: '철근상', lead: 5, f: `슬래브 ${num(slabA)}㎡×20m/㎡×0.995kg/m${rc ? '' : '+테두리보 4가닥'}, 이음 10%` });
  add('c-rebar-d16', S, G, '개구부 보강 철근 D16', 'SD400', '톤', d16 * 1.05, { waste: 3, per: 0.1, ou: '×100kg', price: 87000, labor: 420000, where: '철근상', lead: 5, tip: '창 모서리에서 45도로 금이 가는 걸 막는다.', f: `외벽 개구부 ${m.extOpen.length}곳 둘레 4가닥` });
  add('c-form', S, G, '벽 거푸집', '유로폼 임대+폼타이·박리제', '㎡', formW, { waste: 3, price: 12500, labor: 42000, where: '가설재 임대', lead: 5, f: rc ? `외벽 ${num(ext)}㎡×양면` : `테두리보 옆면 ${num(extL)}m×0.3m×2` });
  add('c-form-slab', S, G, '바닥 거푸집', '코팅합판 12mm+각재', '㎡', formS, { waste: 5, per: 2.977, ou: '장', price: 34000, labor: 42000, where: '목자재상', lead: 4, f: `윗층 바닥+지붕 밑면 ${num(slabA)}㎡` });
  add('c-support', S, G, '동바리 임대', '시스템 서포트 3개월', '㎡', formS, { price: 9000, labor: 7000, where: '가설재 임대', lead: 5, tip: '일찍 빼면 바닥이 처진다. 강도 확인 전엔 손대지 마.', f: `슬래브 ${num(slabA)}㎡` });
  add('c-tie', S, G, '플랫타이·웨지핀', '벽 두께용', '㎡', formW, { per: 30, ou: '봉지', price: 21000, where: '철물점', lead: 1, f: `거푸집 ${num(formW)}㎡÷30㎡` });
  add('c-spacer', S, G, '스페이서·결속선', '벽·슬래브 피복용', '㎡', formW + formS, { per: 40, ou: '봉지', price: 17000, where: '철물점', lead: 1, f: `거푸집 면적÷40㎡` });
  add('c-pump', S, G, '콘크리트 펌프카', rigOf(m.n).pump[0], '회', m.n + 1, { price: rigOf(m.n).pump[1], where: '중기업체', lead: 5, f: `층마다 1회+지붕 1회` });
  add('c-waterstop', S, G, '지수재', '수팽창 고무 20×10', 'm', m.P, { waste: 5, per: 10, ou: '롤', price: 32000, labor: 2000, lead: 3, tip: '기초와 벽 이음으로 물 들어오는 길을 막는다.', f: `둘레 ${num(m.P)}m` });
  add('c-test', S, G, '콘크리트 강도시험', '공시체 제작·압축', '회', m.n + 2, { price: 90000, where: '품질시험기관', lead: 7, f: `타설 ${m.n + 2}회(기초·층·지붕)마다 1조` });
  add('c-insert', S, G, '매립 전선관·박스', 'CD관 16, 8각·4각 박스', '㎡', slabA + (rc ? ext : 0), { per: 25, ou: '식', price: 38000, labor: 1500, where: '전기자재상', lead: 2, f: `슬래브${rc ? '+벽' : ''} 면적÷25㎡` });
  if (rc) {
    add('c-block-int', S, G, '내부 칸막이 블록', '시멘트블록 6인치 390×190×150', '장', m.q.intWallNet * 13, { waste: 4, price: 1250, labor: 1800, lead: 3, tip: '칸막이만 블록으로 봄. 내력벽(무게 받는 벽)은 구조도면대로 콘크리트로.', f: `내벽 ${num(m.q.intWallNet)}㎡×13장/㎡` });
    add('c-mortar-int', S, G, '조적용 몰탈', '레미탈 40kg', '포', m.q.intWallNet * 0.6, { waste: 5, price: 6300, lead: 2, f: `내벽 ${num(m.q.intWallNet)}㎡×0.6포` });
    add('c-lintel', S, G, '문 위 인방', '100×150 콘크리트', 'm', sum(m.opens.filter(o => !o.ext), o => o.w / 1000 + 0.4), { waste: 5, price: 13000, labor: 5000, lead: 4, f: `내부 개구부 ${m.opens.filter(o => !o.ext).length}곳 (폭+40cm)` });
  } else {
    add('b-brick-ext', S, G, '외벽 시멘트벽돌', '190×90×57, 1.0B(두께 19cm)', '장', ext * 149, { waste: 5, per: 1000, ou: '천장', price: 98000, labor: 300, lead: 3, tip: '쌓기 전날 물 축여. 하루 1.2m(17단) 넘게 쌓지 마.', f: `외벽 ${num(ext)}㎡×149장/㎡` });
    add('b-brick-int', S, G, '내벽 시멘트벽돌', '0.5B(두께 9cm)', '장', m.q.intWallNet * 75, { waste: 5, per: 1000, ou: '천장', price: 98000, labor: 320, lead: 3, f: `내벽 ${num(m.q.intWallNet)}㎡×75장/㎡` });
    add('b-mortar', S, G, '조적용 몰탈', '레미탈 40kg', '포', ext * 2.4 + m.q.intWallNet, { waste: 5, price: 6300, lead: 2, f: `외벽 ${num(ext)}㎡×2.4포+내벽 ${num(m.q.intWallNet)}㎡×1포` });
    add('b-mesh', S, G, '벽돌 보강 철망', '와이어메쉬 폭 150', 'm', ext / 0.6 + m.q.intWallNet / 0.6, { waste: 10, per: 25, ou: '롤', price: 26000, lead: 3, f: `벽 높이 60cm마다 1줄` });
    add('b-lintel', S, G, '문·창 위 인방', '철근콘크리트 190×190', 'm', sum(m.opens, o => o.w / 1000 + 0.4), { waste: 5, price: 21000, labor: 8000, lead: 4, tip: '양쪽 벽에 20cm씩 걸쳐야 한다.', f: `개구부 ${m.opens.length}곳 (폭+40cm)` });
    add('b-column', S, G, '구조 보강 기둥', '모서리·교차부 철근콘크리트', '곳', m.corners, { price: 95000, labor: 110000, where: C, lead: 5, tip: '벽돌집은 지진에 약하다. 보강 방법은 구조기술사가 정한다.', f: `층별 모서리 ${m.corners}곳` });
  }
}

function stairItems(m, add) {
  if (!m.stairs) return; const S = 'frame', G = '계단', n = m.stairs, own = m.cx ? m.cx.flights.home : n; // 공용 계단 마감은 complex.js
  if (!m.heavy) add('stair-frame', S, G, '계단 골조', m.wood ? '2x12 옆판 3줄+합판 24mm' : 'C형강+합판 24mm', '세트', n, { price: 620000, labor: 700000, where: m.wood ? '목자재상' : '스틸하우스 자재상', lead: 7, tip: '단높이·단너비가 한 단이라도 다르면 걸려 넘어진다.', f: `층 사이 ${n}곳` });
  add('stair-tread', 'finish', G, '계단판·챌판', '집성목 30mm, 15단 기준', '세트', own, { price: 950000, labor: 450000, where: '목자재상', lead: 10, f: `층 사이 ${own}곳` });
  add('stair-rail', 'finish', G, '계단 난간·손잡이', '평철 분체도장, 높이 90cm 안팎 권장', '세트', own, { price: 900000, labor: 300000, where: '금속공사업체', lead: 14, tip: '살 간격 10cm 이하로. 아이 머리가 끼지 않는 폭.', f: `층 사이 ${own}곳` });
}

export function roofItems(m, plain) {
  const heavyLabor = /^(r-(rafter|ridge$|ridge-s|ceil|tie|osb|fascia)|rf-(joist|osb$|parapet$))/, boost = crew(plain), add = (id, ...a) => (heavyLabor.test(id) ? boost : plain)(id, ...a);
  const S = 'roof', G = '지붕', R = m.R, pa = m.pitchedArea, light = !m.heavy, fin = m.fin.roof || '', W = '지붕자재상';
  if (pa > 0) {
    const slope = Math.hypot(1, m.roof.pitch), RF = light ? partsOf(m).rafter : null, at = RF ? partsOf(m).opts.spacing : 406, rsp = at / 1000, raf = pa / rsp * 1.06, span = R.span, size = RF?.size === '2x12' ? '2x12' : '2x10', type = m.roof.type; // 서까래 규격은 members() 결과. 단열재 자리 때문에 2x10부터(도면과 같은 규칙)
    if (m.wood) {
      const real = (span + m.roof.overhang / 1000) * slope, cuts = Math.max(1, Math.ceil(real / 4.88 - 0.005)), piece = Math.min(4.88, real / cuts), rl = pick(piece); // 한 본에서 서까래(또는 이음 조각) 하나만 나온다. 자투리는 못 쓴다고 봄
      add('r-rafter', S, G, '서까래', `구조목 ${size} @${at}, ${rl[1]}자`, 'm', raf, { waste: 5, per: piece, ou: `본(${rl[1]}자)`, price: Math.round((size === '2x12' ? 9200 : 7000) * rl[2] / 100) * 100, labor: 4800, where: '목자재상', lead: 7, tip: `지붕을 받치는 경사 나무. 받침 사이(수평) ${num(RF.span / 1000)}m에 맞춘 예비 규격.${RF.fits ? '' : ' 규격재로 안 돼. 중간 받침이나 공학목재가 필요.'}${/안쪽/.test(RF.how) ? ' 안쪽 내력벽을 서까래 밑까지 올려 받친다고 본 값.' : ''} ${cuts > 1 ? ` 한 줄 ${num(real, 2)}m라 ${cuts}토막으로 잇는데, 이음은 꼭 받침 위에서.` : ''} 눈 많은 지역은 구조계산 필수.`, f: `경사면 ${num(pa)}㎡÷${rsp}m×끝단 1.06=${num(raf)}m` });
      if (R.ridge + R.hip + R.valley > 0) add('r-ridge', S, G, '용마루보', '공학목재 LVL/글루램, 구조계산 필요', 'm', R.ridge + R.hip + R.valley, { waste: 5, price: 52000, labor: 17000, where: '목자재상', lead: 14, tip: '지붕 꼭대기 보. 천장을 뚫린 모양으로 하면 이게 지붕 무게 절반을 받는다.', f: `용마루 ${num(R.ridge)}m${R.hip ? `+귀서까래 ${num(R.hip)}m` : ''}${R.valley ? `+골 서까래 ${num(R.valley)}m` : ''}` });
      if (type !== '외쪽') { const top = m.floors.at(-1), C = joistOf(m, 'roof'); add('r-ceil', S, G, '천장 장선', `구조목 ${C.size} @${C.at}`, 'm', top.area / C.sp * 1.05, { waste: 5, per: 4.88, ou: '본(16자)', price: Math.round(LUM[C.size] * 4.88 / 100) * 100, labor: 2800, where: '목자재상', lead: 7, tip: '서까래가 벽을 밖으로 미는 힘을 붙잡는다. 빼면 벽이 벌어진다.', f: `꼭대기층 ${num(top.area)}㎡÷${C.sp}m×1.05` }); }
      add('r-tie', S, G, '서까래 고정 철물', '허리케인 타이', '개', Math.ceil((R.eave + R.high) / rsp), { waste: 5, price: 1500, labor: 1500, where: '목구조 철물 온라인', lead: 6, tip: '태풍 때 지붕이 날아가지 않게 벽에 묶는 쇠.', f: `처마 ${num(R.eave + R.high)}m÷${rsp}m` });
      add('r-fascia', S, G, '처마·박공 띠장', '구조목 2x8', 'm', R.eave + R.high + R.verge, { waste: 8, per: 3.66, ou: '본(12자)', price: 19400, labor: 4500, where: '목자재상', lead: 5, f: `처마 ${num(R.eave + R.high)}m+박공 ${num(R.verge)}m` });
    } else if (m.steel) {
      add('r-rafter-s', S, G, '스틸 서까래', `C200×1.6T @${at}`, 'm', raf, { waste: 5, price: 11500, labor: 4600, where: '스틸하우스 자재상', lead: 14, f: `경사면 ${num(pa)}㎡÷${rsp}m×1.06` });
      add('r-ridge-s', S, G, '용마루 보', 'C200 2겹/H형강, 구조계산 필요', 'm', R.ridge + R.hip + R.valley, { waste: 5, price: 42000, labor: 17000, where: '스틸하우스 자재상', lead: 14, f: `용마루+귀${R.valley ? '+골' : ''} ${num(R.ridge + R.hip + R.valley)}m` });
    }
    if (light) add('r-osb', S, G, '지붕 OSB', '11.1mm 4×8자', '㎡', pa, { waste: 10, per: 2.977, ou: '장', price: 14500, labor: 6500, where: '목자재상', lead: 5, tip: '판 사이 H클립. 비 오기 전에 방수시트까지 하루에 끝내.', f: `경사 지붕 ${num(pa)}㎡(처마 포함)` });
    if (light) add('r-clip', S, G, 'H클립', '11mm용', '개', pa * 1.3, { per: 250, ou: '상자', price: 22000, where: '목구조 철물 온라인', lead: 5, f: `${num(pa)}㎡×1.3개` });
    add('r-under', S, G, '지붕 방수시트', '자착식 아스팔트 시트 1m×20m', '㎡', pa, { waste: 15, per: 20, ou: '롤', price: 98000, labor: 5000, where: W, lead: 4, tip: '진짜 방수층은 마감재가 아니라 이 시트. 아래에서 위로, 10cm 이상 겹쳐.', f: `경사 지붕 ${num(pa)}㎡` });
    add('r-ice', S, G, '처마·골 보강 방수', '고점착 시트 폭 1m', 'm', R.eave + R.high * 0.5 + R.valley, { waste: 10, per: 20, ou: '롤', price: 125000, labor: 3000, where: W, lead: 4, tip: '눈 녹은 물이 처마에서 얼어 거꾸로 올라오는 걸 막는다.', f: `처마 ${num(R.eave)}m${R.valley ? `+골짜기 ${num(R.valley)}m` : ''}` });
    if (R.valley > 0) add('r-valley', S, G, '골짜기 후레싱(강판)', '컬러강판 0.5T 이상, 폭 600 접이', 'm', R.valley, { waste: 10, per: 3, ou: '본(3m)', price: 36000, labor: 12000, where: W, lead: 5, tip: '두 지붕 물이 모이는 줄. 제일 먼저 새는 자리라 밑에 보강 시트를 먼저 깔아.', f: `두 지붕이 만나는 안쪽 줄 ${num(R.valley)}m(경사 길이)` });
    const mt = /슁글/.test(fin) ? { n: '아스팔트 슁글', s: '이중그림자, 3㎡/팩', per: 3, ou: '팩', p: 39000, l: 14000, w: 10, lead: 5, t: '경사 3/12(약 14도)보다 낮으면 샌다. 못은 접착선 바로 위.' }
      : /기와/.test(fin) ? { n: fin, s: '점토/시멘트 기와, 기와걸이 포함', per: 1, ou: '㎡', p: 46000, l: 38000, w: 5, lead: 14, t: '1㎡에 40~50kg. 강판의 10배라 서까래를 키워야 한다.' }
      : /징크|티타늄|알루미늄/.test(fin) ? { n: fin, s: '돌출이음(거멀접기) 0.5T급', per: 1, ou: '㎡', p: /티타늄/.test(fin) ? 95000 : 48000, l: 42000, w: 10, lead: 10, t: '컬러강판을 징크라고 파는 곳이 많다. 견적서에 재질과 두께를 적어달라고 해.' }
      : { n: fin || '컬러강판', s: '0.5T 이상, 돌출이음', per: 1, ou: '㎡', p: 27000, l: 30000, w: 10, lead: 7, t: '두께 0.5mm 이상, 도막 보증서 확인. 길이는 현장 실측 후 주문.' };
    add('r-finish', S, G, '지붕 마감재 ' + mt.n, mt.s, '㎡', pa, { waste: mt.w, per: mt.per, ou: mt.ou, price: mt.p, labor: mt.l, where: W, lead: mt.lead, tip: mt.t, f: `경사 지붕 ${num(pa)}㎡(처마 포함)` });
    if (!/슁글/.test(fin)) add('r-batten', S, G, '지붕 통기 쫄대', '방부 30×38 @450', 'm', pa / 0.45, { waste: 5, per: 3.6, ou: '본', price: 3600, labor: 1200, where: '목자재상', lead: 4, tip: '마감재 밑 공기길. 여름 열과 결로를 뺀다.', f: `${num(pa)}㎡÷0.45m` });
    add('r-ridgecap', S, G, '용마루 마감·환기', '벤트형 후레싱', 'm', (R.ridge + R.hip) || R.high, { waste: 5, per: 3, ou: '본(3m)', price: 42000, labor: 9000, where: W, lead: 7, f: `꼭대기·귀 ${num((R.ridge + R.hip) || R.high)}m` });
    add('r-flash', S, G, '처마·박공 후레싱', '컬러강판 0.5T 절곡', 'm', R.eave + R.high + R.verge, { waste: 7, per: 3, ou: '본(3m)', price: 21000, labor: 7000, where: W, lead: 5, tip: '후레싱=모서리에 덧대는 접힌 철판. 물길을 밖으로 돌린다.', f: `처마 ${num(R.eave + R.high)}m+박공 ${num(R.verge)}m` });
    add('r-gutter', S, G, '처마 물받이(거터)', '컬러강판/PVC 반원 125', 'm', R.eave, { waste: 5, per: 3, ou: '본(3m)', price: 27000, labor: 11000, where: W, lead: 5, tip: '10m에 5cm 기울여. 받침쇠는 60cm마다.', f: `물 떨어지는 처마 ${num(R.eave)}m` });
    const dp = Math.max(2, Math.ceil(R.eave / 10)), eh = m.d.areas.eaveHeight / 1000;
    add('r-down', S, G, '선홈통', 'Ø75~100, 엘보·고정쇠 포함', 'm', dp * eh, { waste: 10, per: 3, ou: '본(3m)', price: 23000, labor: 8000, where: W, lead: 5, f: `${dp}곳×처마 높이 ${num(eh, 2)}m` });
    const sof = Math.max(0, m.roof.planArea - sum(m.roof.rects, r => r.w * r.h) / 1e6);
    add('r-soffit', S, G, '처마 밑판', '시멘트보드/스틸 소핏, 통기형', '㎡', sof, { waste: 10, per: 2.977, ou: '장', price: 32000, labor: 15000, where: W, lead: 5, tip: '통기 구멍 있는 걸로. 구멍 쪽에 방충망.', f: `지붕 평면−벽 위 면적=${num(sof)}㎡` });
    add('r-vent', S, G, '벽 통기구·방충망', '처마·하단 통기용', 'm', R.eave + R.high, { waste: 5, per: 2, ou: '본', price: 7500, labor: 1500, where: W, lead: 4, f: `처마 ${num(R.eave + R.high)}m` });
    if (m.heavy && type !== '평지붕') add('r-screed', S, G, '경사면 고름·프라이머', '아스팔트 프라이머 18L', '㎡', pa, { per: 45, ou: '통', price: 42000, labor: 1500, where: W, lead: 3, f: `${num(pa)}㎡÷45㎡/통` });
  }
  if (m.flatArea > 0) {
    const J = m.wood ? joistOf(m, 'flat') : null, sp = J ? J.sp : L, fa = m.flatArea, up = m.flatPeri * 0.6, name = pa > 0 ? '아래층 옥상·테라스' : '평지붕';
    if (light) { add('rf-joist', S, name, '평지붕 장선', m.wood ? `구조목 ${J.size} @${J.at}` : 'C235×1.6T @406', 'm', fa / sp * 1.08, { waste: 5, per: m.wood ? 4.27 : 1, ou: m.wood ? '본(14자)' : 'm', price: m.wood ? Math.round(LUM[J.size] * 4.27 / 100) * 100 : 12500, labor: 4400, where: m.wood ? '목자재상' : '스틸하우스 자재상', lead: 7, tip: m.wood ? `받침 사이 ${num(J.span, 2)}m에 맞춘 예비 규격.${J.fits ? '' : ' 규격재로 안 되는 방이 있어. 중간에 보를 넣어.'} 구조계산을 따라.` : '걸침 폭 4.2m 넘으면 중간에 보. 구조 확인.', f: `${num(fa)}㎡÷${sp}m×1.08` });
      add('rf-osb', S, name, '평지붕 바탕판', 'OSB 18mm', '㎡', fa + up, { waste: 8, per: 2.977, ou: '장', price: 27500, labor: 6500, where: '목자재상', lead: 5, f: `바닥 ${num(fa)}㎡+파라펫 안쪽 ${num(up)}㎡` });
      add('rf-parapet', S, name, '파라펫 골조', m.wood ? '2x6, 높이 60cm' : 'C140, 높이 60cm', 'm', m.flatPeri, { waste: 8, price: 14500, labor: 9000, where: m.wood ? '목자재상' : '스틸하우스 자재상', lead: 7, f: `둘레 ${num(m.flatPeri)}m` }); }
    else add('rf-parapet-c', S, name, '파라펫 콘크리트', '높이 60cm×두께 20cm, 거푸집·철근 포함', 'm', m.flatPeri, { price: 42000, labor: 38000, where: '레미콘사', lead: 5, f: `둘레 ${num(m.flatPeri)}m` });
    add('rf-taper', S, name, '물매 잡기', light ? '경사 단열재(1/50)' : '고름 몰탈 평균 5cm', '㎡', fa, { waste: 5, price: light ? 19000 : 9500, labor: 9000, where: '단열재상', lead: 7, tip: '평지붕도 평평하면 안 된다. 1m에 2cm 기울여.', f: `${num(fa)}㎡` });
    add('rf-membrane', S, name, '노출 방수시트', 'TPO/PVC 1.5T, 열풍 융착', '㎡', fa + up, { waste: 10, price: 24000, labor: 26000, where: '방수자재상', lead: 7, tip: '전문업체에 맡기고 하자보증서를 받아. 담수시험(물 채우기) 48시간.', f: `바닥 ${num(fa)}㎡+치켜올림 ${num(m.flatPeri)}m×0.6m` });
    add('rf-coping', S, name, '파라펫 두겁', '컬러강판 절곡 폭 300', 'm', m.flatPeri, { waste: 7, per: 3, ou: '본(3m)', price: 36000, labor: 11000, where: W, lead: 6, f: `둘레 ${num(m.flatPeri)}m` });
    add('rf-drain', S, name, '루프드레인·비상 배수구', 'Ø100', '개', Math.max(2, Math.ceil(fa / 40) + 1), { price: 42000, labor: 35000, where: '배관자재상', lead: 3, tip: '하나가 막혀도 물이 빠지게 최소 2개.', f: `${num(fa)}㎡÷40㎡+비상 1개` });
    add('rf-down', S, name, '옥상 배수관', 'Ø100 PVC/강판', 'm', Math.max(2, Math.ceil(fa / 40) + 1) * m.d.areas.eaveHeight / 1000, { waste: 10, per: 4, ou: '본(4m)', price: 26000, labor: 8000, where: '배관자재상', lead: 2, f: '드레인마다 지상까지' });
  }
}
