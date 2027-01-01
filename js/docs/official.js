// 관공서용 작성 초안: 건축신고서(허가신청서), 착공신고 준비표, 사용승인 준비표, 위임장, 토지사용승낙서, 사전 문의 질문지
import { T, val, blank, kdate, clean } from './render.js';
import { fmt } from '../core/ui.js';
const n2 = v => fmt.n(v, 2), m2 = v => n2(v) + '㎡', m = mm => n2(mm / 1000) + 'm';
export const today = () => fmt.iso(new Date());
/** 필로티 아래에 주차가 들어가나 */
const under = c => c.F?.piloti > .5;
const owner = { k: 'owner', label: '건축주 이름', init: c => c.p.meta.owner || '' };
const place = { k: 'place', label: '대지 위치(지번)', init: c => c.p.meta.address || '', hint: '땅·법규 화면의 주소를 가져와' };
const NOID = '건축주의 주민등록번호·전화번호·사는 곳은 저장하지 않아. 출력한 뒤 직접 적거나 세움터에서 바로 입력해.';
const signNames = v => val(v.owner, '건축주 이름');
/** 서류 목록에서 이 단계에 낼 것만 [준비됨, 이름] 으로 */
const evid = (c, ids) => ids.map(id => c.docs.find(d => d.id === id)).filter(d => d && d.state !== 'no').map(d => [c.items[d.id]?.st === 'done', d.title + (d.state === 'maybe' ? ' (해당 여부 확인)' : '') + (c.items[d.id]?.memo ? ` · 보관: ${clean(c.items[d.id].memo)}` : '')]);

const report = { id: 'report', name: '건축신고서 작성 초안', nameOf: c => c.pp.type === '건축신고' ? '건축신고서 작성 초안' : '건축허가 신청서 작성 초안', group: '관공서', official: true, desc: '공식 서식의 칸 순서대로 집 정보를 채워. 세움터에 옮겨 적거나 건축사에게 넘겨', note: NOID,
  fields: [owner, place, { k: 'extraLot', label: '관련 지번', hint: '여러 필지일 때만' }, { k: 'zone2', label: '용도지구·용도구역', init: c => c.s.district && c.s.district !== '없음' ? c.s.district : '' },
    { k: 'arch', label: '설계 건축사사무소' }, { k: 'annex', label: '부속건축물 동수', type: 'number', min: 0, init: () => 0 }, { k: 'green', label: '조경 면적', type: 'number', min: 0, suffix: '㎡', hint: '조례 대상일 때만' }, { k: 'park', label: '주차 대수', type: 'number', min: 0, init: c => c.park },
    { k: 'sewCap', label: '하수처리 용량', hint: '처리시설 업체가 계산해 줘. 예: 5인용' }, { k: 'date', label: '작성일', type: 'date', init: today }],
  warn: (v, c) => [...(c.d.warnings.length ? [`평면에 고칠 곳이 ${c.d.warnings.length}개 있어. 면적이 틀릴 수 있으니 평면 설계부터 고쳐.`] : []), ...(c.p.meta.sample ? ['지금은 예시 집이야. 내 땅과 평면을 넣으면 숫자가 바뀌어.'] : [])],
  build: (v, c) => { const { s, A, H, d, pp } = c, bcr = c.cover / c.siteNet * 100, far = A.gross / c.siteNet * 100, kind = pp.type === '건축신고' ? '건축 신고서' : '건축허가 신청서';
    return [T.title(kind, '[V] 신축  [  ] 증축  [  ] 개축  [  ] 대수선  [  ] 용도변경'),
      T.h('1. 건축주'), T.kv([['성명(법인명)', signNames(v)], ['생년월일(사업자등록번호)', blank('직접 기입')], ['주소', blank('직접 기입')], ['전화번호', blank('직접 기입')], ['전자우편 송달 동의', '[  ] 동의함   [  ] 동의하지 않음']]),
      T.h('2. 설계자'), T.kv([['성명 / 자격번호', blank('건축사 기입')], ['사무소명 / 신고번호', val(v.arch, '건축사사무소')], ['사무소 주소 / 전화번호', blank('건축사 기입')]]),
      T.h('3. 대지조건'), T.kv([['대지위치', val(v.place, '시·군·구, 읍·면·동, 번지')], ['관련지번', clean(v.extraLot) || '해당 없음'], ['지목', s.landCategory], ['용도지역', s.zone], ['용도지구 / 용도구역', clean(v.zone2) || '토지이용계획확인서로 확인']]),
      T.h('4. 전체 개요'), T.kv([['대지면적', m2(c.siteNet) + (Math.abs(c.siteNet - A.site) > .005 ? ` (도로 후퇴로 ${m2(A.site - c.siteNet)} 제외)` : '')], ['건축면적', m2(c.cover)], ['건폐율', n2(bcr) + '%'], ['연면적 합계', m2(A.gross)], ['연면적 합계(용적률 산정용)', m2(A.gross)], ['용적률', n2(far) + '%'],
        ['건축물 명칭', `${c.F ? c.p.meta.name || c.use : '단독주택'}(생략 가능)`], ['주건축물 수 / 부속건축물', `1동 / ${Number(v.annex) || 0}동`], ['주용도', c.legal], ['세대·호·가구 수', c.units], ['총 주차대수', `${Number(v.park) || 0}대(${under(c) ? '필로티 하부 및 옥외 자주식' : '옥외 자주식'})`], ['조경면적', Number(v.green) ? m2(v.green) : '해당 없음 또는 조례 확인'], ['하수처리시설', `형식: ${s.sewer} / 용량: ${s.sewer === '공공하수도' ? '해당 없음(공공하수도 연결)' : val(v.sewCap, '용량')}`], ['급수', s.water]]),
      T.h('5. 동별 개요(주건축물 1동)'), T.kv([['주용도', c.legal], ['주구조', H.system], ['지붕(지붕틀) / 마감', `${H.roof.type} / ${H.finishes.roof}`], ['외벽 마감', H.finishes.ext], ['층수(지상 / 지하)', `지상 ${A.floors}층 / 지하 없음`], ['높이 / 처마높이', `${m(A.height)} / ${m(A.eaveHeight)}`], ['층고', d.floors.map(f => `${f.name} ${m(f.height)}`).join(', ')], ['건축면적 / 연면적', `${m2(c.cover)} / ${m2(A.gross)}`], ['승강기', c.lift ? '승객용 1대' : '없음']]),
      T.h('6. 층별 개요'), T.table(['층', '구조', '용도', '면적(㎡)'], [...d.floors.map(f => [f.name, H.system, c.floorUse(f), n2(f.area)]), ['합계', '', '', n2(A.gross)]], [3]),
      T.h('7. 일괄처리 사항(함께 신청할 허가·신고)'), T.check(c.docs.filter(x => x.bundle && ['permit', 'start'].includes(x.phase) && x.state !== 'no').map(x => [x.state === 'need', x.title + (x.state === 'maybe' ? ' (해당 여부 확인)' : '')])),
      T.h('8. 첨부 서류'), T.check(evid(c, ['land-use', 'design-set', 'proxy', 'soil', 'dev-act', 'farm-convert', 'forest-convert', 'septic-install', 'drain-install', 'parking-plan', 'fire-plan', 'energy-plan', 'access-plan'])),
      T.p(`위와 같이 ${pp.type}${pp.type === '건축신고' ? '를 합니다' : '를 신청합니다'}.`), T.sign(kdate(v.date), [['건축주', signNames(v)]]), T.p(`${blank('특별자치시장·특별자치도지사, 시장·군수·구청장')} 귀하`),
      T.small(`작성 근거: 건축법 제11조·제14조, 같은 법 시행규칙 별지 제6호서식(신고, 2025-07-31 개정본 공개 확인). 칸 구성은 서식을 따라 정리한 것으로 세움터 화면과 다를 수 있음. 면적은 벽 중심선 기준 자동 계산값이며 건축사 확인 필요.`)]; } };

const start = { id: 'start', name: '착공신고 준비표', group: '관공서', official: true, desc: '착공신고서 칸과 첨부서류를 한 장에. 빠진 서류가 바로 보여', note: NOID,
  fields: [owner, place, { k: 'permitNo', label: '신고(허가) 번호' }, { k: 'permitDate', label: '신고(허가)일', type: 'date' }, { k: 'startDay', label: '착공 예정일', type: 'date', init: c => c.start }, { k: 'endDay', label: '준공 예정일', type: 'date', init: c => c.end },
    { k: 'arch', label: '설계자(사무소)' }, { k: 'sup', label: '공사감리자(사무소)' }, { k: 'builder', label: '시공자 상호', init: c => c.self ? '건축주 직접 시공' : '' }, { k: 'manager', label: '현장관리인 이름', mem: true }, { k: 'grade', label: '현장관리인 자격', hint: '예: 건축 분야 초급 기술인' }],
  warn: (v, c) => [...(c.mode === 'self' && !c.pp.selfBuild.ok ? [c.pp.selfBuild.why] : []), ...(v.permitDate && v.startDay && c.report && (new Date(v.startDay) - new Date(v.permitDate)) / 864e5 > 365 ? ['신고일부터 1년을 넘겨 착공해. 신고 효력이 사라질 수 있으니 연장 신청을 확인해.'] : []), ...(v.startDay && v.endDay && v.endDay < v.startDay ? ['준공일이 착공일보다 빨라.'] : [])],
  build: (v, c) => [T.title('착공신고 준비표', '건축법 제21조, 시행규칙 별지 제13호서식 작성용'),
    T.kv([['신고인(건축주)', signNames(v)], ['주소 / 전화번호', blank('직접 기입')], ['허가(신고)번호 / 일자', `${val(v.permitNo, '번호')} / ${kdate(v.permitDate)}`], ['대지위치', val(v.place, '번지')], ['착공 예정일', kdate(v.startDay)], ['준공 예정일', kdate(v.endDay)]]),
    T.h('건축관계자'), T.table(['구분', '성명·사무소', '등록·자격'], [['설계자', val(v.arch, '설계자'), blank('자격번호')], ['공사시공자', val(v.builder, '시공자'), c.self ? '해당 없음(건축주 직접 시공)' : blank('건설업 등록번호')], ['공사감리자', c.report ? clean(v.sup) || '해당 없음(건축신고 대상, 확인)' : val(v.sup, '감리자'), c.report && !clean(v.sup) ? '' : blank('자격번호')], ['현장관리인·건설기술인', val(v.manager, '이름'), val(v.grade, '자격')]]),
    T.h('건축물 개요'), T.kv([...(c.F ? [['주용도 / 규모', `${c.legal} / ${c.units}`]] : []), ['구조 / 층수', `${c.H.system} / 지상 ${c.A.floors}층`], ['건축면적 / 연면적', `${m2(c.cover)} / ${m2(c.A.gross)}`], ['최대 터파기 깊이', `${m(c.H.foundation.depth || 0)} (지반면 기준, 구조도와 대조)`]]),
    T.h('첨부·사전 준비'), T.check(evid(c, ['arch-contract', 'builder-contract', 'supervisor', 'design-set', 'structure-doc', 'soil', 'manager', 'tech-guide', 'demolish', 'asbestos', 'waste-plan', 'dust', 'noise', 'injury-ins', 'job-ins', 'temp-building', 'super-ask', 'designer-join', 'fire-start'])),
    T.h('현장 확인'), T.check([[false, '경계 말뚝 네 귀퉁이 확인, 사진 보관'], [false, '지하 매설물(가스·수도·통신) 위치 확인'], [false, '이웃 담장·벽 균열 사진 보관'], [false, '임시전기·임시화장실·소화기 설치'], [false, '착공신고 수리 통지 확인 후 굴착']]),
    T.small('허가권자는 신고를 받은 날부터 3일 이내에 수리 여부 또는 처리기간 연장 여부를 통지함(건축법 제21조 제3항). 2026-12-30 확인.')] };

const approval = { id: 'approval', name: '사용승인 신청 준비표', group: '관공서', official: true, desc: '준공 검사 받기 전에 증명서와 현장을 한 번에 점검', note: NOID,
  fields: [owner, place, { k: 'permitNo', label: '신고(허가) 번호' }, { k: 'startDay', label: '실제 착공일', type: 'date' }, { k: 'endDay', label: '공사 완료일', type: 'date', init: c => c.end }, { k: 'changed', label: '설계와 다르게 지은 곳', type: 'textarea', hint: '없으면 비워. 있으면 건축사에게 먼저 알려' }],
  warn: (v, c) => { const left = evid(c, ['septic-done', 'drain-done', 'power-check', 'gas-check', 'address']).filter(x => !x[0]).length; return left ? [`검사 증명 ${left}가지가 아직 준비 전이야. 서류 체크에서 끝낸 것을 표시해.`] : []; },
  build: (v, c) => [T.title('사용승인 신청 준비표', '건축법 제22조, 시행규칙 제16조, 별지 제17호서식 작성용'),
    T.kv([['건축주', signNames(v)], ['대지위치', val(v.place, '번지')], ['허가(신고)번호', val(v.permitNo, '번호')], ['착공일 / 공사완료일', `${kdate(v.startDay)} / ${kdate(v.endDay)}`], ['주용도 / 구조', `${c.legal} / ${c.H.system}`], ['층수 / 높이', `지상 ${c.A.floors}층 / ${m(c.A.height)}`], ['건축면적 / 연면적', `${m2(c.cover)} / ${m2(c.A.gross)}`], ['변경 사항', clean(v.changed) || '없음']]),
    T.h('첨부·검사 증명'), T.check(evid(c, ['as-built', 'supervisor', 'change', 'septic-done', 'drain-done', 'well-done', 'power-check', 'gas-check', 'boiler-cert', 'telecom', 'fire', 'address', 'dev-done', 'road-occupy', 'material-cert', 'super-paid', 'fire-done', 'lift-check', 'piloti-video', 'defect-deposit'])),
    T.h('현장검사 전 직접 재 볼 것'), T.table(['항목', '도면값', '실측값'], [['건폐율', n2(c.cover / c.siteNet * 100) + '%', blank('')], ['가장 가까운 경계까지', m(Math.min(...c.d.edges.map(e => e.setback))), blank('')], ['최고 높이', m(c.A.height), blank('')], ['주차 자리', `${c.park}대, 일반형 2.5m × 5.0m`, blank('')], ...(c.F ? [['공용 계단·복도 폭', '도면값 확인', blank('')], ['호수 표시와 세대별 면적', c.units, blank('')]] : []), ['1층 바닥 높이', m(c.H.foundation.height), blank('')]]),
    T.check([[false, '계단·데크·2층 난간 설치와 흔들림 확인'], [false, '정화조 뚜껑과 배수 맨홀이 보이게 정리'], [false, '도면에 없는 창고·덮개(캐노피) 없음'], [false, '건물번호판 부착'], [false, '진입로와 배수로 마감'], [false, '공사용 컨테이너와 폐기물 반출']]),
    T.small('허가권자는 사용승인신청서를 받은 날부터 7일 이내에 현장검사를 실시함(시행규칙 제16조). 2026-12-30 확인.')] };

const PROXY = ['건축신고(허가) 신청서 작성·제출·보완', '의제 협의 서류 제출·보완', '착공신고', '설계변경 신고(허가)', '사용승인 신청', '접수증·신고필증·승인서 수령'];
const proxy = { id: 'proxy', name: '건축주 위임장', group: '관공서', official: true, desc: '건축사가 대신 접수할 때. 맡길 일만 골라', note: NOID,
  fields: [owner, place, { k: 'agent', label: '맡을 사람(사무소)' }, { k: 'scope', label: '맡길 일', type: 'checks', options: PROXY, init: () => PROXY.slice(0, 2).concat(PROXY[5]) }, { k: 'until', label: '위임 끝나는 날', type: 'date' }, { k: 'date', label: '작성일', type: 'date', init: today }],
  warn: v => [...(!v.scope?.length ? ['맡길 일을 하나 이상 골라.'] : []), ...(!v.until ? ['끝나는 날을 정해 두면 안전해.'] : [])],
  build: (v, c) => [T.title('위 임 장'), T.h('위임인(건축주)'), T.kv([['성명', signNames(v)], ['생년월일', blank('직접 기입')], ['주소 / 연락처', blank('직접 기입')]]), T.h('수임인(대리인)'), T.kv([['성명·사무소명', val(v.agent, '건축사사무소')], ['자격·등록번호', blank('직접 기입')], ['주소 / 연락처', blank('직접 기입')]]),
    T.h('위임할 건축물'), T.kv([['대지위치', val(v.place, '번지')], ['용도 / 연면적', `${c.legal}(신축) / ${m2(c.A.gross)}`]]),
    T.p('위임인은 위 건축물에 관한 아래 업무를 수임인에게 위임합니다.'), T.ol(v.scope?.length ? v.scope : [blank('위임할 업무')]), T.p(`위임 기간: 작성일부터 ${v.until ? kdate(v.until) + '까지' : blank('종료일') + '까지'}. 위에 적지 않은 업무와 공사계약 체결, 대금 수령은 위임하지 않습니다.`),
    T.sign(kdate(v.date), [['위임인', signNames(v)], ['수임인', val(v.agent, '대리인')]]), T.small('접수 기관이 인감증명서 또는 신분증 사본을 요구할 수 있으니 접수 전에 확인할 것.')] };

const landuse = { id: 'landuse', name: '토지사용승낙서', group: '계약', desc: '집터나 진입로가 남의 땅일 때 땅 주인에게 받아', note: '땅 주인의 주민등록번호와 주소는 저장하지 않아. 땅 주인이 직접 적게 해.',
  fields: [{ ...owner, label: '쓰는 사람(건축주)' }, { k: 'lord', label: '땅 주인 이름', mem: true }, { k: 'lot', label: '빌리는 땅 지번', init: () => '' }, { k: 'jimok', label: '그 땅의 지목' }, { k: 'whole', label: '땅 전체 면적', type: 'number', min: 0, suffix: '㎡' }, { k: 'part', label: '쓸 면적', type: 'number', min: 0, suffix: '㎡' },
    { k: 'purpose', label: '쓰는 목적', options: ['진입도로 및 상하수도·전기 관로 설치', '건축물 부지', '공사용 임시 통로 및 자재 적치', '배수로 설치'] }, { k: 'term', label: '기간', init: () => '건축물이 있는 동안(멸실 시까지)' }, { k: 'fee', label: '사용료', init: () => '무상' }, { k: 'date', label: '작성일', type: 'date', init: today }],
  warn: v => [...(Number(v.part) > Number(v.whole) && Number(v.whole) ? ['쓸 면적이 땅 전체보다 커.'] : []), ...(/임시/.test(v.purpose) && /멸실/.test(v.term) ? ['임시로 쓰는 땅이면 기간을 공사 끝나는 날로 바꿔.'] : [])],
  build: (v, c) => [T.title('토지사용승낙서'), T.h('1. 토지의 표시'), T.table(['소재지·지번', '지목', '전체 면적(㎡)', '사용 승낙 면적(㎡)'], [[val(v.lot, '지번'), val(v.jimok, '지목'), Number(v.whole) ? n2(v.whole) : blank('면적'), Number(v.part) ? n2(v.part) : blank('면적')]], [2, 3]),
    T.h('2. 사용 내용'), T.kv([['사용자', signNames(v)], ['사용 목적', v.purpose], ['건축할 대지', val(c.p.meta.address, '건축 대지 지번')], ['건축물', `${c.legal}, 지상 ${c.A.floors}층, 연면적 ${m2(c.A.gross)}`], ['사용 기간', val(v.term, '기간')], ['사용료', val(v.fee, '사용료')]]),
    T.h('3. 승낙 조건'), T.ol(['토지소유자는 위 목적의 건축 인허가 신청과 공사, 완공 후 통행 및 관로 유지·보수를 위한 사용을 승낙한다.', '사용자는 승낙한 면적과 위치를 벗어나 사용하지 않으며, 공사로 생긴 훼손은 사용자 비용으로 복구한다.', '토지소유자가 토지를 양도하는 경우 이 승낙 내용을 양수인에게 알리고 승계하도록 협력한다.', '통행 또는 관로 설치를 위한 지역권 설정등기가 필요한 경우 당사자가 협의하여 진행하고 비용은 사용자가 부담한다.', '승낙 위치는 첨부한 지적도에 색으로 표시하고 양쪽이 서명한다.']),
    T.p('본인은 위 토지의 소유자로서 위와 같이 토지 사용을 승낙합니다.'), T.sign(kdate(v.date), [['토지소유자', val(v.lord, '성명')], ['주민등록번호', blank('소유자 직접 기입')], ['주소 / 연락처', blank('소유자 직접 기입')], ['사용자(건축주)', signNames(v)]]), T.small('첨부: 토지소유자 인감증명서, 토지 등기사항증명서, 사용 위치를 표시한 지적도. 공유 토지는 공유자별 서명이 필요한지 허가권자에게 확인할 것.')] };

const inquiry = { id: 'inquiry', name: '시·군·구청 전화 질문지', group: '현장', desc: '땅 사기 전 건축과에 물어볼 것과 답 적는 칸', fields: [place, { k: 'date', label: '전화한 날', type: 'date', init: today }, { k: 'dept', label: '부서' }],
  build: (v, c) => [T.title('건축 가능 여부 사전 문의'), T.kv([['지번', val(v.place, '지번')], ['지을 집', `${c.legal}${c.F ? `(${c.units})` : ''}, ${c.H.system}, 지상 ${c.A.floors}층, 연면적 ${m2(c.A.gross)}, 높이 ${m(c.A.height)}`], ['땅', `${c.s.zone}, 지목 ${c.s.landCategory}, ${m2(c.A.site)}`], ['문의일 / 부서', `${kdate(v.date)} / ${val(v.dept, '부서')}`]]),
    T.table(['물어볼 것', '답변'], [[`이 지번에 ${c.F ? `${c.legal}(${c.units})` : '단독주택'}을 지을 수 있습니까? 조례상 건폐율·용적률은 몇 %입니까?`, ''], ...(c.F ? [[`부설주차장은 조례상 몇 대입니까? 법령 기준으로는 ${c.park}대로 계산했습니다.`, ''], ['대지 안의 공지와 일조 거리는 조례상 몇 m입니까?', ''], ...(c.F.ns ? [['1층에 일반음식점·휴게음식점·소매점이 모두 가능합니까?', '']] : []), ['공사감리자 지정 신청은 어디에 합니까? 지정까지 며칠 걸립니까?', ''], ['소방서 동의 대상입니까?', '']] : []), [`이 규모는 ${c.pp.type} 대상이 맞습니까?`, ''], ['접한 길이 건축법상 도로입니까? 폭과 후퇴선은 어떻게 봅니까?', ''], ['공공하수도 처리구역입니까? 아니면 정화조와 오수처리시설 중 무엇입니까?', ''], ['상수도관이 어디까지 와 있습니까?', ''], [c.farm || c.forest ? `${c.s.landCategory} 전용이 가능합니까? 예상 부담금은 얼마입니까?` : '개발행위허가가 필요한 땅입니까?', ''], ['경관·지구단위·문화재·군사 등 겹친 규제가 있습니까?', ''], ['최근 이 동네에서 허가가 거절된 사례가 있습니까?', '']].map(r => [r[0], blank('')])), T.small('전화 답변은 참고용이며 법적 효력이 없음. 답변한 부서와 날짜를 남길 것.')] };
export const OFFICIAL = [report, proxy, start, approval, landuse, inquiry];
