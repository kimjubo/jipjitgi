// 직영 단독주택 작업 목록. 기간은 2~4명 한 팀을 가정한 기준값이라 업체와 확인이 필요하다(화면에서 수정 가능).
// 필드: cal(work|office|cure) rain/cold(날씨 민감) concrete(겨울 회피 대상) hold(멈춤점) check(확인 항목) basis(기간 근거)
const up = (q, rate, base = 0) => Math.max(1, Math.ceil(base + q / rate));
import { liftOf } from './lift.js';
import { complexOf } from './boq/complex.js';
import { complexTasks } from './schedule-complex.js';
const RURAL = /관리지역|농림|자연환경/;

/** 신고/허가 간이 판정(건축법 제14조). 정밀 판정은 rules.js permitPath */
export function permitGuess(project, d) {
  const a = d.areas, small = a.gross <= 100, rural = RURAL.test(project.site.zone) && a.gross < 200 && a.floors < 3 && project.site.district !== '지구단위계획구역' && !project.site.disaster;
  return small || rural ? '건축신고' : '건축허가';
}

export function buildTasks(project, d, opts = {}) {
  const H = project.house, S = project.site, q = d.q, G = d.areas.gross || 1, F = Math.max(1, d.floors.length), sys = H.system;
  const light = sys === '목구조' || sys === '경량철골', rc = sys === '철근콘크리트', brick = sys === '조적', flat = H.roof.type === '평지붕' || d.roofs.some(r => r.type === '평지붕');
  const wins = d.floors.reduce((s, f) => s + f.walls.reduce((k, w) => k + w.openings.filter(o => o.kind === 'window' || (o.kind === 'door' && w.ext)).length, 0), 0);
  const baths = d.floors.reduce((s, f) => s + f.rooms.filter(r => r.type === 'bath').length, 0), septic = !/공공|하수관|하수도/.test(S.sewer), well = /지하수|관정/.test(S.water);
  const permit = opts.permitType || permitGuess(project, d), farm = S.landCategory && S.landCategory !== '대', E1 = q.extWallNet, clad = H.finishes.ext || '';
  const cladRate = /벽돌|석재|타일/.test(clad) ? 12 : 22, stucco = /스타코|스터코|미장/.test(clad), top = F, lift = liftOf(d), L = [];
  const add = (stage, id, name, who, days, deps, x = {}) => L.push({ id, stage, name, who, days, deps: deps.filter(Boolean), cal: 'work', tip: '', ...x });
  const n1 = v => v.toLocaleString('ko-KR', { maximumFractionDigits: 0 });

  // 준비·설계
  add('prep','p_land','땅 서류·규제 확인','건축주',3,[],{ cal:'office', tip:'토지이용계획확인서, 지적도, 등기부를 떼. 도로에 붙은 땅인지부터 봐' });
  add('prep','p_survey','경계측량 신청·입회','한국국토정보공사',10,['p_land'],{ cal:'office', tip:'말뚝 박는 날 이웃과 같이 서 있어. 말뚝은 사진으로 남겨', basis:'신청 밀림에 따라 달라짐. 확인 필요' });
  add('prep','p_soil','땅 단단한지 확인(지내력 조사)','지반조사 업체',5,['p_survey'],{ rain:1, tip:'논이나 메운 땅이면 꼭 해. 기초 방식이 바뀔 수 있어' });
  add('prep','p_plan','평면 확정','건축주',up(G,20,10),['p_land'],{ tip:'가구를 놓아 보고 정해. 착공 뒤 바꾸면 돈이 몇 배로 들어', basis:`10일 + 연면적 ${n1(G)}㎡ ÷ 20㎡/일` });
  add('prep','p_arch','건축사 계약·설계도서 작성','건축사',up(G,15,15),['p_plan','p_survey'],{ cal:'office', tip:'이 앱 도면을 들고 가면 회의가 짧아져. 도장은 건축사가 찍어', basis:`15일 + ${n1(G)}㎡ ÷ 15㎡/일` });
  add('prep','p_struct','구조 확인·단열 계산','구조 전문가',(rc || brick ? 10 : 7) + 4 * Math.max(0, F - 2),['p_plan','p_soil'],{ cal:'office', tip:'구조안전확인서는 자격자 몫이야. 직접 못 써' });
  add('prep','p_quote','업체 3곳 견적·계약','건축주',14,['p_arch'],{ tip:'같은 물량표로 받아야 비교가 돼. 선금은 적게, 공정마다 나눠 줘' });

  if (lift) add('prep','p_lift','엘리베이터 고르기·승강로 도면 받기','승강기 업체',10,['p_plan'],{ cal:'office', tip:'피트 깊이, 승강로 안쪽 크기, 전기 방식을 도면으로 받아. 이게 없으면 기초를 못 파', basis:'추정. 업체 확인 필요' });

  // 인허가
  const wait = permit === '건축신고' ? (farm ? 20 : 5) : 14;
  add('permit','a_apply',`${permit} 접수·처리`,'시군구청',wait,['p_arch','p_struct'],{ cal:'office', tip: permit === '건축신고' ? '신고도 접수가 끝이 아니야. 신고필증을 받아야 해' : '보완 요청이 오면 그만큼 멈춰. 담당자 번호를 적어 둬', basis: permit === '건축신고' ? '건축법 제14조: 5일 안에 수리 통지, 다른 부서 협의가 필요하면 20일' : '기준값 14일. 지자체에 확인 필요' });
  add('permit','a_fix','보완 요청 대응','건축사',5,['a_apply'],{ cal:'office', tip:'첫 접수에서 한 번에 끝나는 경우는 드물어. 여유로 잡은 칸이야', basis:'여유분' });
  if (farm) add('permit','a_farm','농지·산지 전용 부담금 납부','건축주',5,['a_apply'],{ cal:'office', tip:'부담금을 내야 허가증이 나와. 예산에 미리 넣어' });
  if (septic) add('permit','a_septic','정화조(개인하수처리시설) 설치신고','설비업체',5,['a_apply'],{ cal:'office', tip:'집 크기에 맞는 인용(처리 용량)인지 확인해', basis:'기준값. 시군구청 확인 필요' });
  add('permit','a_start','착공신고','건축주·건축사',3,['a_fix','p_quote', farm && 'a_farm'],{ cal:'office', tip:'수리되기 전에 땅 파면 불법이야', basis:'건축법 제21조, 정부24 처리기간 3일' });
  add('permit','a_insure','산재·고용보험 성립신고','건축주',1,['s_fence'],{ cal:'office', tip:`산재보험은 한 명만 써도 대상이야. 고용보험은 ${G <= 100 ? '건축주가 직접 짓는 100㎡ 이하 집이면 빠져' : '100㎡를 넘으니 같이 들어'}. 착공일부터 14일 안에 근로복지공단에 내`, basis:'근로복지공단 성립신고서: 착공일부터 14일 이내. 고용보험 제외는 고용보험법 시행령 제2조' });

  // 가설·토공
  add('site','s_temp','임시 전기·물 신청','전기업체',7,['a_fix'],{ cal:'office', tip:'신고필증 사본이 필요해. 전기 없으면 첫날부터 멈춰' });
  add('site','s_fence','울타리·화장실·공사 안내판','건축주',2,['a_start'],{ tip:'소화기, 안전모, 구급함도 이날 갖춰. 이웃에 연락처를 돌려' });
  add('site','s_mark','부지 정리·집 자리 표시(규준틀)','토공업체',2,['s_fence'],{ rain:1, tip:'네 모서리 대각선 두 개 길이가 같아야 직각이야' });
  if (S.slopePct >= 10) add('site','s_retain','비탈 정리·옹벽','토목업체',10,['s_mark'],{ rain:1, cold:1, concrete:1, tip:'높이 2m 넘는 옹벽은 따로 신고 대상이야. 건축사에게 물어봐' });
  add('site','s_dig','터파기','굴착기 기사',up(q.slabArea,80,1),['s_mark','s_temp', S.slopePct >= 10 && 's_retain'],{ rain:1, cold:1, concrete:1, tip:'매설관 위치부터 확인해. 파낸 흙 둘 곳도 정해 둬', basis:`1일 + 바닥 ${n1(q.slabArea)}㎡ ÷ 80㎡/일` });
  add('site','s_base','잡석 다짐·밑바닥 콘크리트','토공업체',2,['s_dig'],{ rain:1, cold:1, concrete:1, tip:'발로 밟아 푹 꺼지면 다시 다져. 물 고인 채로 붓지 마' });

  // 기초
  add('foundation','f_pipe','바닥 밑 배관 묻기','설비업체',up(baths,3,1),['s_base'],{ rain:1, tip:'변기와 배수구 자리를 도면과 줄자로 맞춰. 굳으면 못 옮겨' });
  add('foundation','f_insul','방습 비닐·기초판 밑 단열재','기초팀',1,['f_pipe'],{ rain:1, tip:'비닐은 넉넉히 겹쳐서 테이프로 막아. 단열재 사이 틈도 메워' });
  if (lift) add('foundation','f_lift','엘리베이터 피트 만들기·방수','기초팀',4,['f_pipe','p_lift'],{ rain:1, cold:1, concrete:1, tip:'업체 도면의 깊이와 크기를 다시 재. 물이 스며들면 기계가 녹슬어', basis:'추정 4일' });
  add('foundation','f_rebar','거푸집·철근 배근','철근팀',up(q.slabArea,35,1),['f_insul', lift && 'f_lift'],{ rain:1, tip:'철근은 바닥에서 떠 있어야 해. 받침(스페이서)을 넉넉히 깔아', basis:`1일 + ${n1(q.slabArea)}㎡ ÷ 35㎡/일` });
  add('foundation','f_check','기초 철근 검측','감리·건축주',1,['f_rebar'],{ hold:true, tip:'감리에게 이틀 전에 알려. 통과 전엔 레미콘을 부르지 마', check:['철근 굵기와 간격이 도면과 같다','철근 밑 받침이 서 있고 흙에 안 닿는다','모서리와 이음 겹침 길이가 도면대로다','배관 자리와 앵커볼트 자리를 쟀다','사진을 줄자와 같이 찍었다'] });
  add('foundation','f_pour','기초 콘크리트 붓기','펌프카·타설팀',1,['f_check'],{ rain:1, cold:1, concrete:1, tip:'레미콘 송장의 강도를 도면과 비교해. 현장에서 물 타면 돌려보내' });
  add('foundation','f_cure','기초 굳히기(양생)','건축주',7,['f_pour'],{ cal:'cure', cure:1, tip:'마르지 않게 물 뿌리고 덮어. 추우면 보온덮개로 5℃ 넘게 지켜', basis:'20℃에서 7일 기준값. 기온이 낮으면 적산온도로 늘림' });
  add('foundation','f_strip','거푸집 떼기·되메우기·먹줄','기초팀',2,['f_cure'],{ rain:1, tip:'기초 윗면 높이차를 재. 여기서 삐뚤면 벽이 다 삐뚤어' });

  // 골조
  let prev = 'f_strip'; const area = i => d.floors[i - 1]?.area || G / F;
  if (light) {
    add('frame','fr_sill','토대(벽 받침)·앵커 고정', '골조팀',2,[prev],{ rain:1, tip:'기초와 나무 사이에 방습재(씰실러)를 빼먹지 마' }); prev = 'fr_sill';
    for (let i = 1; i <= F; i++) {
      if (i > 1) { add('frame',`fr_floor${i}`,`${i}층 바닥 짜기`,'골조팀',up(area(i),30,1),[prev],{ rain:1, tip:'장선(바닥 받치는 가로 부재) 간격과 못 간격을 확인해' }); prev = `fr_floor${i}`; }
      add('frame',`fr_wall${i}`,`${i}층 벽 세우기`,'골조팀',up(area(i),25,2),[prev, i > 1 && 'fr_scaf'],{ rain:1, tip:'벽마다 수직을 재고 임시 버팀대를 대. 바람 부는 날은 멈춰', basis:`2일 + ${n1(area(i))}㎡ ÷ 25㎡/일` }); prev = `fr_wall${i}`;
      if (i === 1) { add('frame','fr_scaf','비계(작업 발판) 설치','비계팀',F + 1,[prev],{ rain:1, tip:'발판과 난간이 다 있어야 올라가. 추락이 제일 큰 사고야' }); }
    }
    add('roof','rf_truss','서까래 올리기','골조팀',up(d.q.roofArea,45,2),[prev,'fr_scaf'],{ rain:1, tip:'허리케인 타이(바람에 안 날리게 잡는 철물)를 서까래마다 박아' });
    if (lift) add('frame','fr_lift','승강로 철골 틀 세우기','철골팀',F + 2,[prev,'fr_scaf','p_lift'],{ rain:1, tip:'기초에서 꼭대기까지 수직이 맞아야 해. 나무 벽에 기대지 마', basis:`2일 + ${F}개 층` });
    add('frame','fr_check','골조·철물 검측','감리·건축주',1,['rf_truss', lift && 'fr_lift'],{ hold:true, tip:'덮기 전 마지막 기회야. 사진으로 다 남겨', check:['벽 수직과 바닥 수평을 쟀다','창문 위 보(헤더) 크기가 도면대로다','기초 연결 철물과 허리케인 타이가 다 있다','못 간격이 도면대로다','젖은 나무를 말렸다'] });
    add('roof','rf_sheath','지붕 합판·방수시트','지붕팀',up(d.q.roofArea,80,1),['fr_check'],{ rain:1, tip:'아래에서 위로 겹쳐 붙여. 비가 새면 여기부터 의심해' });
    add('insul','i_wrap','외벽 합판·투습방수지','골조팀',up(E1,80,1),['fr_check'],{ rain:1, tip:'습기는 나가고 비는 막는 천이야. 찢어진 곳은 테이프로 바로 막아' });
  } else {
    add('frame','fr_scaf','비계(작업 발판) 설치','비계팀',F + 1,[prev],{ rain:1, tip:'발판과 난간이 다 있어야 올라가. 추락이 제일 큰 사고야' }); prev = 'fr_scaf';
    for (let i = 1; i <= F; i++) {
      if (brick) { add('frame',`fr_brick${i}`,`${i}층 벽돌 쌓기`,'조적팀',up(area(i),10,2),[prev],{ rain:1, cold:1, concrete:1, tip:'하루에 1.5m보다 높이 쌓지 마. 밑이 눌려', basis:`2일 + ${n1(area(i))}㎡ ÷ 10㎡/일` }); prev = `fr_brick${i}`; }
      add('frame',`fr_form${i}`,brick ? `${i}층 테두리보·윗바닥 거푸집·철근` : `${i}층 벽·윗바닥 거푸집·철근·배관`,'형틀·철근팀',up(area(i),brick ? 25 : 12,2),[prev],{ rain:1, tip:'전선관과 배관 구멍을 지금 넣어. 굳은 뒤 뚫으면 철근이 잘려', basis:`2일 + ${n1(area(i))}㎡ ÷ ${brick ? 25 : 12}㎡/일` });
      add('frame',`fr_chk${i}`,`${i}층 철근 검측`,'감리·건축주',1,[`fr_form${i}`],{ hold:true, tip:'통과 전엔 콘크리트 붓지 마', check:['철근 굵기, 간격, 겹침이 도면대로다','거푸집과 철근 사이가 떠 있다','받침 기둥(동바리)이 흔들리지 않는다','전선관과 구멍 위치를 쟀다','사진을 줄자와 같이 찍었다'] });
      add('frame',`fr_pour${i}`,`${i}층 콘크리트 붓기`,'펌프카·타설팀',1,[`fr_chk${i}`],{ rain:1, cold:1, concrete:1, tip:'한 번에 높이 붓지 말고 나눠서 다져. 구멍(곰보)이 덜 생겨' });
      add('frame',`fr_cure${i}`,`${i}층 1차 굳히기`,'건축주',4,[`fr_pour${i}`],{ cal:'cure', cure:1, tip:'벽 옆면만 뗄 수 있는 시기야. 윗바닥 받침 기둥은 그대로 둬', basis:'벽 옆면 5MPa까지 20℃ 4일 기준값. 강도 시험으로 확정' }); prev = `fr_cure${i}`;
    }
    add('frame','fr_shore','윗바닥 받침 기둥 유지','건축주',14,[`fr_pour${top}`],{ cal:'cure', cure:1, tip:'14일은 어림이야. 강도 시험 결과와 구조 담당 확인이 있어야 빼', basis:'기준값. KCS 14 20 12는 날짜보다 압축강도로 판단. 확인 필요' });
    add('frame','fr_strip','받침 기둥 해체·정리','형틀팀',3,['fr_shore',`fr_cure${top}`],{ hold:true, tip:'위에서 아래로, 가운데부터 천천히. 밑에 사람 두지 마', check:['강도 시험 결과를 받았다','구조 담당이나 감리가 빼도 된다고 했다','금 가거나 처진 곳이 없다'] });
    if (rc && q.intWallNet > 0) add('frame','fr_block','안쪽 칸막이 벽 쌓기','조적팀',up(q.intWallNet,20,1),['fr_strip'],{ tip:'문 자리 위에 인방(문 위 가로보)을 걸쳐. 하루에 다 올리지 말고 나눠 쌓아', basis:`1일 + 안벽 ${n1(q.intWallNet)}㎡ ÷ 20㎡/일` });
    add('roof','rf_base','지붕 바탕 정리·단열','방수팀',up(d.q.roofArea,40,1),[`fr_cure${top}`],{ rain:1, tip:'물 빠지는 기울기를 물 부어 확인해' });
  }
  const deck = light ? 'rf_sheath' : 'rf_base';
  if (flat) {
    add('roof','rf_mem','평지붕 방수','방수팀',up(d.roofs.filter(r => r.type === '평지붕').reduce((s, r) => s + r.area, 0),40,2),[deck],{ rain:1, cold:1, tip:'배수구 둘레와 모서리를 두 겹으로. 새는 곳은 거의 거기야' });
    add('roof','rf_flood','평지붕 물 채우기 시험','건축주·방수팀',2,['rf_mem'],{ cal:'cure', hold:true, tip:'48시간 채워 두고 아래층 천장을 봐. 구조가 물 무게를 버티는지 먼저 확인해', check:['배수구를 막고 물을 채웠다','48시간 뒤 물 높이가 그대로다(증발 조금은 정상)','아래 천장이 말라 있다'], basis:'기준값 48시간' });
  }
  if (H.roof.type !== '평지붕') add('roof','rf_cover','지붕재 덮기','지붕팀',up(d.mainRoof?.area || q.roofArea,50,1),[deck],{ rain:1, tip:'용마루와 굴뚝 둘레 마감을 사진으로 받아' });
  const roofDone = [H.roof.type !== '평지붕' && 'rf_cover', flat && 'rf_flood'].filter(Boolean), frameDone = light ? 'fr_check' : rc && q.intWallNet > 0 ? 'fr_block' : 'fr_strip';
  add('roof','rf_gutter','물받이·빗물관 바탕','지붕팀',1,roofDone,{ rain:1, tip:'호스로 물을 부어 한쪽에 안 고이는지 봐' });

  // 창호
  add('window','w_order','창호 발주·공장 제작','창호업체',35,[light ? 'f_check' : `fr_cure${top}`, 'p_quote'],{ cal:'cure', tip: light ? '도면 치수로 먼저 주문하고 벽을 거기에 맞춰. 기다리는 날이 줄어' : '골조가 선 뒤 구멍을 재서 주문해', basis:'제작 5주 기준값. 업체 확인 필요' });
  add('window','w_install','창·현관문 달기','창호업체',up(wins,6,1),['w_order', light ? 'i_wrap' : 'fr_strip', ...(light ? ['rf_sheath'] : [])],{ rain:1, tip:'밑틀부터 수평을 맞춰. 유리 스티커의 성능값을 사진 찍어 둬', basis:`1일 + ${wins}개 ÷ 6개/일` });
  add('window','w_check','창 둘레 물샘 확인','건축주',1,['w_install'],{ hold:true, tip:'밖에서 호스로 물을 뿌리고 안쪽을 만져 봐', check:['방수 테이프를 아래, 옆, 위 순서로 붙였다','창 둘레 틈을 단열 폼으로 메웠다','물을 뿌려도 안이 말라 있다','문이 저절로 열리거나 닫히지 않는다'] });

  // 전기·설비
  const dry = [...roofDone, frameDone];
  add('mep','m_plumb','수도·배수 배관','설비업체',up(G,40,1),dry,{ tip:'배수관은 기울기가 생명이야. 수평기로 재', basis:`1일 + ${n1(G)}㎡ ÷ 40㎡/일` });
  add('mep','m_elec','전기 배선·콘센트 상자','전기공사업체',up(G,40,1),dry,{ tip:'등록된 전기공사업체만 할 수 있어. 콘센트는 생각보다 두 배로' });
  add('mep','m_vent','환기·에어컨 배관','냉난방업체',up(G,80,1),dry,{ tip:'에어컨 물 빠지는 관도 기울기가 있어야 해' });
  add('mep','m_net','인터넷·CCTV 선','통신업체',1,['m_elec'],{ tip:'방마다 랜선 한 줄. 나중에 하면 벽을 뜯어' });
  add('mep','m_press','배관 수압 시험','설비업체',1,['m_plumb'],{ hold:true, tip:'압력계 바늘을 시작과 끝에 찍어', check:['압력을 올린 뒤 바늘이 안 떨어졌다','이음매가 말라 있다','배수관에 물을 부어 막힘이 없다'] });
  add('mep','m_mid','벽 닫기 전 중간 점검','감리·건축주',1,['m_press','m_net','m_vent','w_check'],{ hold:true, tip:'모든 벽을 정면에서 찍어. 10년 뒤 못 하나 박을 때도 쓰여', check:['벽마다 정면 사진을 찍었다','전선이 못 박을 자리에서 떨어져 있다','외벽 구멍을 다 막았다','배관이 도면 위치와 같다'] });

  // 단열
  add('insul','i_ext','바깥 단열재 붙이기','단열팀',up(E1,45,1),['w_check', !light && 'fr_strip'],{ rain:1, cold: light ? 0 : 1, tip:'판 사이 틈은 폼으로 메워. 틈 하나가 결로 자리야', basis:`1일 + 외벽 ${n1(E1)}㎡ ÷ 45㎡/일` });
  if (light) {
    add('insul','i_cav','벽·지붕 속 단열재 채우기','단열팀',up(E1 + d.q.roofArea,80,1),['m_mid'],{ tip:'꾹 누르면 성능이 떨어져. 꽉 차되 눌리지 않게' });
    add('insul','i_vapor','실내 방습지·틈 막기','단열팀',up(E1 + d.q.roofArea,120,1),['i_cav'],{ tip:'방 쪽에 붙여. 콘센트 둘레까지 테이프로 막아' });
  } else add('insul','i_seal','열 새는 곳 보강','단열팀',2,['m_mid','i_ext'],{ tip:'창 둘레, 벽과 지붕이 만나는 곳을 봐. 겨울에 물 맺히는 자리야' });
  add('insul','i_check','단열·방습 검측','감리·건축주',1,[light ? 'i_vapor' : 'i_seal', 'i_ext'],{ hold:true, tip:'단열재 포장지의 두께와 등급을 사진 찍어. 사용승인 때 납품 서류를 요구해', check:['두께와 등급이 도면과 같다','빈 곳과 눌린 곳이 없다','방습지 이음과 구멍을 테이프로 막았다','납품확인서와 시험성적서를 받았다'] });

  // 외장
  if (light && !stucco) add('exterior','e_batten','외벽 바람길(통기층) 쫄대','외장팀',up(E1,90,1),['i_ext'],{ rain:1, tip:'위아래가 뚫려 있어야 바람이 지나가. 벌레망도 같이 달아' });
  add('exterior','e_clad',`외장 시공${clad ? `(${clad})` : ''}`,'외장팀',up(E1,cladRate,2),[light && !stucco ? 'e_batten' : 'i_ext'],{ rain:1, cold: /벽돌|석재|타일/.test(clad) || stucco ? 1 : 0, tip:'땅에서 조금 띄워 시작해. 젖은 흙에 닿으면 썩거나 얼룩져', basis:`2일 + ${n1(E1)}㎡ ÷ ${cladRate}㎡/일` });
  add('exterior','e_seal','실리콘·빗물관·바깥 등','외장팀',2,['e_clad','rf_gutter'],{ rain:1, cold:1, tip:'비 온 다음 날은 실리콘이 안 붙어. 하루 말리고 해' });
  add('exterior','e_unscaf','비계 해체','비계팀',Math.ceil(F / 2),['e_seal'],{ rain:1, tip:'떼기 전에 높은 곳을 다 훑어봐. 다시 세우면 돈이 또 들어' });

  // 내장·방수
  add('interior','n_gyp','석고보드 치기','목공팀',up(q.intWallFace + q.ceiling,70,1),['i_check'],{ tip:'선반이나 TV 걸 자리엔 안에 합판을 먼저 대', basis:`1일 + ${n1(q.intWallFace + q.ceiling)}㎡ ÷ 70㎡/일` });
  if (F > 1) add('interior','n_stair','실내 계단·난간','목공팀',2 + 2 * (F - 1),['n_gyp'],{ tip:'단 높이가 하나라도 다르면 걸려 넘어져. 전부 재' });
  add('interior','n_heat','바닥 난방 배관','설비업체',up(q.floorFinish,60,1),['n_gyp','m_press'],{ tip:'방마다 배관 사진을 찍어. 나중에 바닥에 못 박을 때 봐' });
  add('interior','n_heatchk','난방 배관 수압 시험','설비업체',1,['n_heat'],{ hold:true, tip:'압력을 건 채로 바닥 미장을 해. 새면 바늘이 바로 떨어져', check:['압력 바늘이 그대로다','배관 간격을 쟀다','방마다 사진을 찍었다'] });
  add('interior','n_mortar','바닥 미장(방통)','미장팀',F,['n_heatchk'],{ cold:1, tip:'창문을 닫고 바람을 막아. 급히 마르면 금이 가' });
  add('interior','n_mcure','바닥 굳히기','건축주',7,['n_mortar'],{ cal:'cure', cure:'indoor', tip:'일주일은 무거운 걸 올리지 마. 보일러도 아직 세게 틀지 마', basis:'기준값 7일' });
  add('interior','n_dry','바닥 말리기','건축주',14,['n_mcure'],{ cal:'cure', cure:'indoor', tip:'마루는 바닥이 말라야 깔아. 수분계로 재서 업체 기준을 확인해', basis:'방통 뒤 약 3주 기준값. 수분계로 확정' });
  add('interior','n_wp','욕실·다용도실 방수','방수팀',up(q.wetFloor,10,1),['n_gyp','m_press'],{ cold:1, tip:'벽과 바닥이 만나는 모서리를 먼저. 샤워 자리는 벽도 높게 칠해' });
  add('interior','n_wpdry','방수층 말리기','건축주',2,['n_wp'],{ cal:'cure', tip:'제품 설명서에 적힌 시간을 지켜', basis:'기준값. 제품 설명서 우선' });
  add('interior','n_flood','욕실 물 채우기 시험','건축주·방수팀',2,['n_wpdry'],{ cal:'cure', hold:true, tip:'48시간 채워 둬. 타일 붙인 뒤 새면 전부 뜯어야 해', check:['배수구를 막고 물을 채웠다','시작 높이를 벽에 표시했다','48시간 뒤 높이가 거의 그대로다','아래층과 옆방 벽이 말라 있다'], basis:'기준값 48시간' });
  add('interior','n_wood','문틀·몰딩·붙박이 바탕','목공팀',up(G,40,2),['n_gyp','n_mcure', F > 1 && 'n_stair'],{ tip:'문틀 밑은 마루 두께만큼 띄워' });

  if (lift) {
    add('interior','n_liftmake','엘리베이터 제작','승강기 업체',45,['p_lift','f_check'],{ cal:'cure', tip:'주문서에 정격하중, 층수, 문 방향이 맞는지 봐', basis:'추정 45일. 업체 확인 필요' });
    add('interior','n_liftchk','승강로 크기·수직 재기','승강기 업체',1,[frameDone,'w_check'],{ hold:true, tip:'설치 전에 재야 고칠 수 있어', check:['승강로 안쪽 크기가 도면과 같다','층마다 문 구멍이 한 줄이다','피트에 물이 없다'] });
    add('interior','n_lift','엘리베이터 설치','승강기 업체',5 + 2 * F,['n_liftmake','n_liftchk','m_elec'],{ tip:'승강로에 다른 사람이 들어가지 않게 층마다 막아', basis:`5일 + 층마다 2일. 추정` });
  }

  // 마감
  add('finish','x_tile','타일 붙이기','타일팀',up(q.wetFloor + q.wetWall,14,1),['n_flood','n_mcure'],{ cold:1, tip:'바닥에 물을 부어 배수구로 가는지 봐', basis:`1일 + ${n1(q.wetFloor + q.wetWall)}㎡ ÷ 14㎡/일` });
  add('finish','x_kitmake','주방가구 실측·제작','주방업체',21,['n_gyp'],{ cal:'cure', tip:'냉장고와 식기세척기 모델을 먼저 정해. 1cm로 안 들어가', basis:'제작 3주 기준값' });
  add('finish','x_boiler','보일러·가스 연결','가스 시공 자격자',2,['n_mcure'],{ tip:'가스 연결은 자격자만 할 수 있어. 일산화탄소 경보기도 같이 달아' });
  add('finish','x_paper',/페인트|도장/.test(H.finishes.wall) ? '벽 칠하기' : '도배','도배팀',up(q.intWallFace + q.ceiling,90,1),['n_wood','x_tile'],{ cold:1, tip:'바른 날은 창문을 활짝 열지 마. 급히 마르면 터져' });
  add('finish','x_floor',`바닥 마감${H.finishes.floor ? `(${H.finishes.floor})` : ''}`,'마루팀',up(q.floorFinish,45,1),['n_dry','x_paper','x_boiler'],{ tip:'깔기 전에 보일러를 며칠 돌려 습기를 빼. 벽 쪽 틈은 남겨' });
  add('finish','x_light','조명·콘센트·분전반','전기공사업체',up(G,60,1),['x_paper'],{ tip:'차단기마다 이름표를 붙여' });
  add('finish','x_bath','변기·세면대·수전','설비업체',up(baths,1,1),['x_tile','x_paper'],{ tip:'물을 받아 두고 바닥이 젖는지 하루 봐' });
  add('finish','x_kit','주방가구 설치','주방업체',2,['x_kitmake','x_floor'],{ tip:'상판 밑 배수관에 물을 한 양동이 부어 봐' });
  add('finish','x_door','실내문·손잡이·붙박이장','목공팀',up(q.intDoors,5,1),['x_floor'],{ tip:'문 밑으로 바람이 지나갈 틈을 남겨. 환기가 돼' });
  add('finish','x_clean','하자 점검·청소','건축주',3,['x_light','x_bath','x_kit','x_door'],{ hold:true, tip:'잔금 주기 전에 봐. 돈이 남아 있어야 빨리 고쳐 줘', check:['모든 문과 창을 여닫았다','모든 수도와 배수를 틀어 봤다','모든 전등과 콘센트를 켜 봤다','고칠 곳에 스티커를 붙이고 사진을 찍었다'] });

  // 외부·부대
  if (well) { add('civil','v_well','지하수 파기','지하수 개발업체',7,['s_mark'],{ rain:1, cold:1, tip:'신고부터 해야 해. 정화조와 멀리 떨어뜨려' }); add('civil','v_waterq','지하수 수질검사','검사기관',10,['v_well'],{ cal:'office', tip:'먹는 물 기준 결과지가 사용승인 때 필요할 수 있어', basis:'기준값. 검사기관 확인 필요' }); }
  else add('civil','v_water','수도 본관 연결','수도사업소',14,['a_start'],{ cal:'office', tip:'도로를 파야 하면 굴착 허가가 따로 필요해', basis:'기준값. 수도사업소 확인 필요' });
  add('civil','v_sewer',septic ? '정화조 묻기' : '하수관 연결','설비업체',septic ? 3 : 2,['e_unscaf', septic && 'a_septic'],{ rain:1, tip: septic ? '묻기 전에 물을 채워. 비 오면 빈 통이 떠올라' : '받침(오수받이) 뚜껑을 열어 물이 흐르는지 봐' });
  if (septic) add('civil','v_septchk','정화조 준공검사','시군구청',5,['v_sewer'],{ cal:'office', hold:true, tip:'덮기 전 사진이 필요해. 결과가 있어야 사용승인을 신청해', check:['묻기 전후 사진이 있다','제품 성적서를 받았다','공기펌프가 돌아간다'], basis:'하수도법 제37조, 정부24 처리기간 5일' });
  add('civil','v_drain','빗물 배수로·집수정','토목업체',3,['e_unscaf'],{ rain:1, tip:'빗물이 이웃 땅으로 가면 다툼이 돼. 집에서 멀어지게 기울여' });
  add('civil','v_elec','전기 사용전점검·본계량기','한국전기안전공사',3,['x_light'],{ cal:'office', hold:true, tip:'전기공사업체가 신청해. 점검을 받아야 진짜 전기가 들어와', check:['점검 결과가 적합이다','임시 전기를 해지했다'], basis:'전기안전관리법 제12조, 정부24 처리기간 3일' });
  add('civil','v_pave','마당·주차장 포장','토목업체',up(Math.min(150, Math.max(0, d.areas.site - d.areas.building)),50,2),['v_sewer','v_drain', well ? 'v_waterq' : 'v_water', septic && 'v_septchk'],{ rain:1, cold:1, concrete:1, tip:'주차 칸 크기를 줄자로 재. 사용승인 때 확인해' });
  add('civil','v_fence','담장·대문·나무 심기','조경업체',4,['v_pave'],{ rain:1, tip:'경계 말뚝 안쪽으로. 돈이 모자라면 입주 뒤로 미뤄도 돼' });

  if (lift) add('approval','z_lift','엘리베이터 설치신고·설치검사','승강기 업체·검사기관',10,['n_lift','v_elec'],{ cal:'office', hold:true, tip:'합격 전에는 사람도 짐도 태우지 마. 합격한 날 책임보험을 들어', check:['설치신고 접수증을 받았다','설치검사 합격증을 받았다','책임보험에 들었다'], basis:'승강기 안전관리법 제27조·제28조. 설치 끝난 뒤 10일 안에 신고. 검사 날짜는 확인 필요' });

  // 사용승인
  add('approval','z_addr','건물번호(도로명주소) 신청','건축주',14,['e_unscaf'],{ cal:'office', tip:'번호판을 붙인 사진이 사용승인 때 필요해', basis:'기준값 14일. 시군구청 확인 필요' });
  add('approval','z_docs','준공도면·사진·서류 묶기','건축사·건축주',5,['x_clean','v_elec','v_pave', septic && 'v_septchk','z_addr', lift && 'z_lift'],{ cal:'office', tip:'바뀐 곳이 있으면 도면부터 고쳐. 다르면 승인이 안 나' });
  add('approval','z_apply','사용승인 신청·현장검사','시군구청',7,['z_docs'],{ cal:'office', hold:true, tip:'승인 전에 짐 넣고 살면 불법이야', check:['도면과 집이 같다','주차 칸과 경계가 도면대로다','정화조, 전기, 가스 검사 결과가 있다','단열재 납품 서류가 있다','사용승인서를 받았다'], basis:'건축법 제22조: 신청받고 7일 안에 현장검사' });
  add('approval','z_tax','취득세 신고·납부','건축주',2,['z_apply'],{ cal:'office', tip:'취득일부터 60일이 끝이야. 공사비 영수증을 다 모아 가', basis:'지방세법 제20조: 취득일부터 60일' });
  add('approval','z_reg','소유권 보존등기','건축주·법무사',5,['z_tax'],{ cal:'office', tip:'집이 처음으로 네 이름이 되는 날이야. 직접 해도 돼' });
  add('approval','z_bake','난방 틀고 환기(베이크아웃)','건축주',5,['x_clean'],{ cal:'cure', tip:'새 집 냄새 빼기. 데우고, 활짝 열고, 다시 데워' });
  add('approval','z_move','입주','건축주',1,['z_apply','z_bake'],{ tip:'열쇠를 바꾸고 공사 때 쓰던 비밀번호를 지워' });
  const x = complexOf(project, d); return x ? complexTasks(L, { x, project, d, F, G, rc, light, baths }) : L;
}
