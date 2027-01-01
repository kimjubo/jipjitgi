// 집이 여럿이거나 가게가 있는 건물의 공정. 단독주택 작업표(schedule-tasks.js)를 받아 이름·기간을 고치고 작업을 더한다. 기간은 전부 어림.
const up = (q, rate, base = 0) => Math.max(1, Math.ceil(base + q / rate)), sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
const CREW = ['fr_block', 'fr_mason', 'i_ext', 'e_clad', 'm_plumb', 'm_elec', 'm_vent', 'n_gyp', 'n_wood', 'n_wp', 'x_tile', 'x_paper', 'x_floor', 'x_bath', 'x_light', 'x_door'];
export function complexTasks(L, { x, project, d, F, G, rc, light, baths }) {
  const has = id => L.some(t => t.id === id), T = id => L.find(t => t.id === id), { nh, ns } = x, pil = x.piloti.area > .5, n = v => Math.round(v).toLocaleString('ko-KR');
  const set = (id, o) => { const t = T(id); if (t) Object.assign(t, o); }, need = (id, ...deps) => T(id)?.deps.push(...deps.filter(has));
  /** 어느 작업 바로 뒤에 넣는다 */
  const add = (after, stage, id, name, who, days, deps, o = {}) => L.splice(L.findIndex(t => t.id === after) + 1, 0, { id, stage, name, who, days, deps: deps.filter(has), cal: 'work', tip: '', ...o });
  const rooms = k => x.units.filter(u => u.kind === k).flatMap(u => u.rooms), heat = sum(rooms('home').filter(r => !['stairs', 'lift', 'boiler', 'storage', 'entry'].includes(r.type)), r => r.area);

  // 큰 건물은 층마다 팀을 나눠 같이 일한다고 본다: 250㎡에 한 팀씩, 많아야 세 팀
  const crews = Math.min(3, Math.max(1, G / 250));
  if (crews > 1.05) for (const id of CREW) { const t = T(id); if (t && t.days > 5) Object.assign(t, { days: Math.max(4, Math.ceil(t.days / crews)), basis: `${t.basis ? t.basis + '. ' : ''}여러 층에서 팀을 나눠 같이 일하는 걸로 줄임` }); }

  // 준비: 도급 계약
  set('p_plan', { tip: '집마다 크기와 방 수, 가게 자리부터 정해. 착공 뒤 바꾸면 돈이 몇 배로 들어' });
  set('p_arch', { days: T('p_arch').days + 10, basis: `25일 + ${n(G)}㎡ ÷ 15㎡/일. 세대·주차·소방 협의 몫 10일 더함` });
  set('p_struct', { days: T('p_struct').days + (pil ? 7 : 3), who: '구조기술사', tip: pil ? '필로티는 기둥과 약한 1층을 따로 계산해야 해. 3층부터는 구조기술사가 꼭 들어와' : '세대 벽이 층마다 똑바로 내려오는지부터 봐' });
  if (!x.self || project.ext?.budget?.mode === '도급') set('p_quote', { name: '종합건설사 3곳 견적·도급 계약', days: 21, tip: '등록된 건설사에 맡기는 걸로 잡았어. 등록증, 하자보증, 공사 지연 벌금을 계약서에 넣어' });
  if (!x.self || project.ext?.budget?.mode === '도급') set('a_insure', { who: '시공사', tip: '맡기면 시공사가 신고해. 가입 증명을 받아 둬', basis: '근로복지공단 성립신고서: 착공일부터 14일 이내' });
  set('s_fence', { who: '시공사' });

  // 골조: 필로티
  if (pil && rc) { add('fr_scaf', 'frame', 'fr_pil', '필로티 기둥 철근·거푸집', '형틀·철근팀', up(x.piloti.posts.length, 4, 2), ['fr_scaf', 'f_strip'], { rain: 1, tip: '주차 칸 폭을 다시 재고 기둥을 세워. 띠철근 간격은 도면보다 넓으면 안 돼', basis: `2일 + 기둥 ${x.piloti.posts.length}개 ÷ 4개/일` });
    add('fr_pil', 'frame', 'fr_pilchk', '필로티 기둥 철근 검측', '구조기술사·감리', 1, ['fr_pil'], { hold: true, tip: '이 기둥들이 건물 전체를 받쳐. 구조기술사가 보기 전에는 붓지 마', check: ['굵은 철근 개수가 도면과 같다', '띠철근 간격과 갈고리 모양을 쟀다', '기둥 사이 주차 폭을 쟀다', '사진과 영상을 남겼다'] }); need('fr_form1', 'fr_pilchk'); }

  // 세대별 설비
  if (nh > 1) { for (const id of ['m_plumb', 'm_elec']) set(id, { days: T(id).days + Math.ceil(nh / 3), basis: `집 ${nh}채 나눠 배관·계량기 몫 더함` }); }
  set('m_press', { days: Math.max(1, Math.ceil(nh / 6)), name: nh > 1 ? '집마다 배관 수압 시험' : '배관 수압 시험' });
  if (x.strict) { add('m_vent', 'mep', 'm_fire', '소방 배관·감지기 배선', '소방시설업체', up(G, 80, 2), T('m_elec').deps, { tip: '등록된 소방시설업체만 할 수 있어. 천장 닫기 전에 사진을 찍어', basis: `2일 + ${n(G)}㎡ ÷ 80㎡/일. 대상 설비는 소방서에 확인 필요` }); need('m_mid', 'm_fire'); }

  // 내장: 층간 완충재, 집 안 계단, 온돌은 집만
  if (!x.flights.home) { L = L.filter(t => t.id !== 'n_stair'); L.forEach(t => { t.deps = t.deps.filter(i => i !== 'n_stair'); }); }
  const over = rooms('home').filter(r => r.f.index > 0);
  if (over.length && nh) { const A = sum(over, r => r.area); add('n_gyp', 'interior', 'n_noise', '층간 소음 완충재 깔기', '단열팀', up(A, 120, 1), ['n_gyp', 'm_press'], { tip: '벽 쪽까지 세워 붙여. 몰탈이 벽이나 바닥판에 바로 닿으면 그 자리로 소리가 내려가', basis: `1일 + 윗집 바닥 ${n(A)}㎡ ÷ 120㎡/일` }); need('n_heat', 'n_noise'); }
  const drop = ids => { const by = new Map(L.map(t => [t.id, t])), go = id => ids.includes(id) ? by.get(id).deps.flatMap(go) : [id]; L = L.filter(t => !ids.includes(t.id)).map(t => ({ ...t, deps: [...new Set(t.deps.flatMap(go))] })); };
  if (nh) { set('n_heat', { days: up(heat, 60, 1), name: '집마다 바닥 난방 배관' }); set('n_heatchk', { days: Math.ceil(nh / 6) });
    set('x_boiler', { days: 1 + Math.ceil(nh / 3), name: `보일러·가스 연결(집 ${nh}채)` }); set('x_kit', { days: 1 + Math.ceil(nh / 2), name: `주방가구 설치(집 ${nh}채)` }); }
  else { drop(['n_heat', 'n_heatchk', 'x_boiler', 'x_kitmake', 'x_kit', 'z_bake', 'x_paper', 'x_floor'].filter(has)); set('n_mortar', { name: '바닥 고르기 미장', tip: '가게 바닥은 온수관 없이 고르게만. 입구 턱이 안 생기게 높이를 재' }); }

  // 가게·공용
  if (ns) { const A = sum(rooms('shop'), r => r.area); add('x_light', 'finish', 'x_shop', `가게 마감·냉난방기(${ns}칸)`, '인테리어팀', up(A, 25, 2), ['n_dry', 'n_wood', 'x_tile', 'm_vent'], { tip: '어디까지 해 주고 넘길지 계약서에 적어. 간판 전원과 실외기 자리도 이때 확인', basis: `2일 + 가게 ${n(A)}㎡ ÷ 25㎡/일` }); need('x_clean', 'x_shop'); }
  if (x.commons.length) { add('x_light', 'finish', 'x_core', '공용 계단·복도·난간', '석재·금속팀', 2 + 2 * Math.max(1, x.flights.common), ['n_mcure', 'n_wood'], { tip: '자재 다 올린 뒤 위층부터 내려오며 마감해. 먼저 하면 다 깨져', basis: `2일 + 계단 ${x.flights.common}개 층 × 2일` }); need('x_clean', 'x_core'); }
  if (pil) { add('e_clad', 'exterior', 'e_pil', '필로티 천장 단열·마감', '외장팀', up(x.piloti.area, 30, 2), ['i_check', 'e_clad'], { tip: '윗집 바닥이 얼지 않게 빈틈없이. 배관 점검구 자리를 남겨', basis: `2일 + ${n(x.piloti.area)}㎡ ÷ 30㎡/일` }); need('v_pave', 'e_pil'); }
  set('x_clean', { days: 3 + Math.ceil((nh + ns) / 3), name: '집·가게마다 하자 점검·청소' });

  // 검사·승인
  set('v_water', { name: '수도 본관 연결·계량기 나눠 달기' });
  if (x.strict) { add('v_elec', 'approval', 'z_fire', '소방시설 완공검사', '소방서', 7, ['m_fire', 'x_clean', 'v_elec'], { cal: 'office', hold: true, tip: '증명서가 있어야 사용승인으로 넘어가. 어떤 검사를 받는지 소방서에 미리 물어봐', check: ['감지기와 경종이 울린다', '유도등이 정전 때도 켜진다', '완공검사 증명서를 받았다'], basis: '추정 7일. 소방서 확인 필요' }); need('z_docs', 'z_fire'); }
  if (x.joint) set('z_reg', { name: '집마다 나누는 등기(구분등기)', days: 7, tip: '건축물대장이 집마다 나뉘었는지 먼저 봐. 그래야 한 채씩 팔 수 있어' }); else set('z_reg', { tip: '건물이 처음으로 네 이름이 되는 날이야. 직접 해도 돼' });
  set('z_move', { name: nh && ns ? '입주·가게 넘기기' : ns ? '가게 넘기기' : '입주', who: '건축주', tip: '집마다 열쇠와 계량기 숫자를 적고 사진을 찍어 넘겨' });
  return L;
}
