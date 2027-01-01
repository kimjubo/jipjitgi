// checkRules가 다루지 않는 조문을 지금 프로젝트 숫자에 대입한다. id → {status, text}
import { hasLift } from '../engine/lift.js';
import { isComplex, useOf } from '../data/uses.js';
import { useFacts, parkingFor } from '../engine/uses-rules.js';
import { permitPath } from '../engine/rules.js';
const n = (v, d = 1) => Number(v).toLocaleString('ko-KR', { maximumFractionDigits: d });
const FARM = ['전', '답', '과수원'];
const r = (status, text) => ({ status, text });

/** 경계에서 2m 안을 보는 바깥 창. 벽 바깥면에서 경계까지 어림(벽이 경계와 나란할 때 맞는 값) */
function nearWindows(p, d) {
  const out = [], pos = p.house.pos;
  for (const f of d.floors) for (const w of f.walls) if (w.ext) for (const o of w.openings) if (o.kind === 'window') {
    const pt = [o.x + pos.x, o.y + pos.y], dir = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[w.face];
    for (const e of d.edges) {
      if (e.road || e.outward[0] * dir[0] + e.outward[1] * dir[1] < 0.7) continue;
      const dist = (e.a[0] - pt[0]) * e.outward[0] + (e.a[1] - pt[1]) * e.outward[1] - w.thick / 2;
      if (dist < 2000) out.push({ room: f.rooms.find(x => x.id === (w.rooms[0] || w.rooms[1]))?.name || '방', dist: dist / 1000 });
    }
  }
  return out.sort((a, b) => a.dist - b.dist);
}
const windows = (p, d) => { const w = nearWindows(p, d);
  return w.length ? r('warn', `경계에서 2m 안에 있는 창이 ${w.length}개야. 제일 가까운 건 ${w[0].room} 창, 약 ${n(Math.max(0, w[0].dist), 2)}m. 그 창에서 옆집 안이 보이면 가리개나 불투명 유리를 넣어.`)
    : r('ok', '이웃 쪽 경계에서 2m 안을 보는 창이 없어.'); };
const small = d => d.areas.gross <= 200;

const BASE = {
  'act-14': (p, d) => r('info', `연면적 ${n(d.areas.gross)}㎡, ${d.areas.floors}층. 신고로 접수했다면 1년 안에 착공해.`),
  'act-22': () => r('info', '사용승인서를 받기 전에는 이사 날짜를 잡지 마. 전기, 가스, 정화조 검사 서류를 미리 모아.'),
  'act-24': (p, d) => small(d) ? r('info', `연면적 ${n(d.areas.gross)}㎡라 직영이면 현장관리인 1명을 정해야 해. 착공신고 전에 계약해.`) : r('info', '200㎡를 넘어서 건설사업자가 지어야 해. 현장관리인 대신 건설사가 기술인을 배치해.'),
  'act-53': () => r('info', '이 앱의 평면은 지상층만 다뤄. 지하를 만들더라도 창고나 기계실로만 계획하고 시·군에 확인해.'),
  'dec-27-2': () => r('ok', '단독주택은 해당 없어. 공공 광장을 만들 의무가 없어.'),
  'dec-32': (p, d) => r('info', `${d.areas.floors}층 ${p.house.system}. 착공신고 전에 건축사에게 구조안전 확인서를 받아.`),
  'dec-55': windows, 'civ-243': windows,
  'dec-119': (p, d) => { const o = p.house.roof.type === '평지붕' ? 0 : p.house.roof.overhang;
    return o >= 1000 ? r('warn', `처마가 ${n(o / 1000, 2)}m로 1m 이상이야. 처마 일부가 건축면적에 들어갈 수 있으니 건폐율을 건축사와 다시 계산해.`) : r('ok', `처마가 벽 중심에서 ${n(o / 1000, 2)}m로 1m보다 짧아. 건축면적이 늘지 않아.`); },
  'osh-38': (p, d) => r('warn', `지붕 꼭대기까지 ${n(d.areas.height / 1000, 1)}m야. 2m 넘는 곳에서 일하는 날은 발판, 난간, 안전대를 먼저 준비해. 사람을 직접 부르면 이 의무가 나에게 올 수 있어.`),
  'osr-43': (p, d) => d.areas.floors > 1 ? r('warn', '2층 이상이라 계단 구멍이 생겨. 바닥을 짜는 날 바로 난간이나 고정 덮개를 설치해.') : r('info', '단층이라 바닥 구멍은 적어. 지붕 작업 때 처마 끝과 발판 끝을 막아.'),
  'sap-3': () => r('info', '직영이면 늘 일하는 사람 수를 적어 둬. 5명이 넘을 것 같으면 노무사에게 물어봐. 5명 미만이어도 산재보험은 챙겨.'),
  'dem-30': () => r('info', '땅에 헌 집이나 창고가 있으면 해당해. 빈 땅이면 넘어가. 건축물대장을 떼면 남은 건물이 있는지 나와.'),
  'nlu-56': p => p.site.landCategory === '대' && p.site.slopePct < 5 ? r('info', `지목이 대(집터)이고 경사 ${n(p.site.slopePct)}%. 땅을 크게 깎거나 쌓지 않으면 부담이 작아. 옹벽을 만들 거면 확인해.`) : r('warn', `지목 ${p.site.landCategory}, 경사 ${n(p.site.slopePct)}%. 집터로 모양을 바꾸려면 개발행위허가가 필요할 수 있어. 건축 접수와 묶어 달라고 해.`),
  'farm-34': p => FARM.includes(p.site.landCategory) ? null : r('ok', `지목이 ${p.site.landCategory}야. 전, 답, 과수원이 아니라 보통 해당 없어. 지금 실제로 농사를 짓는 땅이면 확인해.`),
  'farm-35': p => FARM.includes(p.site.landCategory) ? p.site.farmPromo ? r('warn', '농업진흥지역 안이라 농업인 주택도 신고로는 안 돼. 허가 쪽을 봐.') : r('info', '집이 없는 농업인 세대주인지, 땅이 660㎡ 이하인지 봐. 시·군 농정과가 맞다고 하면 신고로 될 수 있어.') : r('ok', '농지가 아니라 보통 해당 없어.'),
  'farm-38': p => FARM.includes(p.site.landCategory) ? null : r('ok', '농지가 아니면 이 부담금은 없어.'),
  'forest-14': p => p.site.landCategory === '임야' ? r('warn', '지목이 임야야. 산지전용허가나 신고가 먼저야. 평균 경사도와 나무 조사가 필요할 수 있으니 측량설계사무소에 견적을 받아.') : r('ok', `지목이 ${p.site.landCategory}라 보통 해당 없어.`),
  'forest-15': p => p.site.landCategory === '임야' ? r('info', '농림어업인이 자기 집을 짓는 경우만 신고로 될 수 있어. 시·군 산림과에 자격을 물어봐.') : r('ok', `지목이 ${p.site.landCategory}라 보통 해당 없어.`),
  'civ-244': p => /공공|하수도/.test(p.site.sewer) ? r('info', '공공하수도에 연결하면 정화조가 없을 수 있어. 우물이나 빗물 저장통을 묻으면 경계에서 2m를 지켜.') : r('warn', `${p.site.sewer}을(를) 묻어야 해. 배치도에서 모든 이웃 경계와 2m 넘게 떨어뜨려.`.replace('정화조을(를)', '정화조를').replace('시설을(를)', '시설을')),
  'civ-216': (p, d) => { const near = d.edges.filter(e => !e.road).map(e => e.setback / 1000), m = Math.min(...near);
    return near.length ? r(m < 1.2 ? 'warn' : 'ok', m < 1.2 ? `이웃 경계까지 ${n(m, 2)}m. 비계(작업 발판) 놓을 자리가 빠듯해. 공사 전에 이웃과 날짜를 적어 약속해.` : `이웃 경계까지 ${n(m, 2)}m. 내 땅 안에서 비계를 세울 수 있어.`) : r('ok', '이웃과 맞닿은 변이 없어.'); },
  'equip-13': p => r('info', `난방 계획은 ${p.house.finishes.heating}. ` + (/보일러/.test(p.house.finishes.heating) ? '보일러 자리는 침실에서 떼고 바깥공기가 통하게 해. 연통 끝이 창문 가까이 오지 않게 해.' : '보일러가 없으면 해당 없어.')),
  'tax-11': () => r('info', '예산 화면에서 취득세를 따로 잡아 둬. 자재 영수증과 인건비 이체 기록을 모아.'),
  'tax-20': () => r('info', '사용승인 받은 날을 공정표에 적고 60일 뒤 날짜에 알림을 걸어.'),
  'reg-65': () => r('info', '건축물대장에 내 이름, 주소, 면적이 맞는지 먼저 봐. 틀리면 등기 전에 고쳐.'),
  'act-80': () => null,
  'dec-34': (p, d) => r('info', d.areas.floors > 1 ? `${d.areas.floors}층. 제일 먼 방에서 계단까지 걷는 길이 30m 안인지 봐. 한 집 크기면 거의 다 맞아.` : '단층이라 문으로 바로 나가면 돼.'),
  'dec-35': (p, d) => d.areas.floors < 5 ? r('ok', `${d.areas.floors}층이라 해당 없어. 5층부터야.`) : null,
  'dec-56': (p, d) => r('ok', `${d.areas.floors}층 한 가족용 단독주택이라 해당 없어. 다가구로 바꾸면 다시 봐.`),
  'act-64': (p, d) => r('ok', `${d.areas.floors}층 ${n(d.areas.gross)}㎡라 의무가 아니야.`), 'dec-89': () => r('ok', '6층짜리 건물 이야기라 해당 없어.'),
  'dec-91-3': (p, d) => r('ok', `${d.areas.floors}층이라 보통 의무는 아니야. 1층을 비워 기둥으로 띄우면 다시 봐.`),
  'nld-71': (p, d) => r('info', `${p.site.zone}, ${d.areas.floors}층. 3층부터는 법규 판정에 층수를 따로 보여 줄게.`),
  ...Object.fromEntries(['lift-27', 'lift-28', 'lift-29', 'lift-30', 'lift-31', 'lift-32', 'lift-82'].map(id => [id, p => hasLift(p) ? null : r('ok', '엘리베이터가 없어서 해당 없어.')])),
  'taxd-28': (p, d) => hasLift(p) || d.areas.gross > 331 || d.areas.site > 662 ? null : r('ok', `연면적 ${n(d.areas.gross)}㎡, 대지 ${n(d.areas.site)}㎡, 엘리베이터 ${hasLift(p) ? '있음' : '없음'}. 걸리는 크기가 아니야.`)
};

/* ---------- 집이 여럿이거나 가게가 있는 건물 ---------- */
const kindName = p => useOf(p).name, many = F => [F.nh && `집 ${F.nh}채`, F.ns && `가게 ${F.ns}칸`].filter(Boolean).join(', ');
const USE = {
  'act-24': (p, d, F, pp) => pp.selfBuild.ok ? r('info', `연면적 ${n(d.areas.gross)}㎡ 가게 건물이라 직영이면 현장관리인 1명을 정해야 해.`) : r('info', `${kindName(p)}, 연면적 ${n(d.areas.gross)}㎡. 건설사업자가 지어야 하니 건설사가 기술인을 배치해.`),
  'act-25': (p, d, F, pp) => r('info', pp.supervision + '.'),
  'dec-19-2': (p, d, F, pp) => pp.designated ? r('warn', '이 건물은 시·군·구가 감리자를 골라. 허가가 나오면 바로 지정 신청부터 해.') : r('info', '허가권자 지정 대상은 아니야. 감리자를 직접 골라 계약해.'),
  'cia-41': (p, d, F, pp) => r(pp.selfBuild.ok ? 'ok' : 'info', pp.selfBuild.why + '.'),
  'cia-36': (p, d, F, pp) => F.nh ? r('info', '집이 들어 있어서 이 목록보다 제41조가 먼저야. 위 판정은 제41조를 봐.') : r(pp.selfBuild.ok ? 'warn' : 'info', pp.selfBuild.ok ? '직접 지을 수 있는 크기야. 학원, 유치원, 병원처럼 목록에 있는 업종은 한 칸도 넣지 마.' : pp.selfBuild.why + '.'),
  'dec-27-2': () => r('ok', '이 크기의 건물은 공공 광장을 만들 의무가 없어.'),
  'dec-34': (p, d) => r('info', `${d.areas.floors}층. 제일 먼 방에서 같이 쓰는 계단까지 30m 안인지 봐. 계단이 두 개 필요한지도 확인해.`),
  'dec-56': (p, d) => r(d.areas.floors >= 3 ? 'warn' : 'info', d.areas.floors >= 3 ? `${d.areas.floors}층 ${kindName(p)}라서 기둥, 보, 바닥이 내화구조여야 해. 법규 판정표의 내화구조 줄을 봐.` : `${d.areas.floors}층이야. 2층 집 합계가 400㎡ 이상이면 내화구조로 해.`),
  'act-64': (p, d) => r('ok', `${d.areas.floors}층 ${n(d.areas.gross)}㎡라 승강기 의무는 아니야. 4층부터는 세입자와 짐을 생각해서 다는 게 좋아.`),
  'dec-91-3': (p, d, F) => F.piloti > .5 && d.areas.floors >= 3 ? r('warn', `1층을 기둥으로 비운 ${d.areas.floors}층이라 구조기술사가 꼭 함께해야 해.`) : d.areas.floors >= 6 ? r('warn', '6층 이상이라 구조기술사가 꼭 함께해야 해.') : r('ok', `${d.areas.floors}층이고 필로티가 없어서 보통 의무는 아니야.`),
  'taxd-28': () => r('info', '집이 여러 채면 한 채씩 따져. 주인집이 아주 크면 세무사에게 물어봐.'),
  'firesys-10': (p, d, F) => !F.nh ? r('info', '집이 없는 건물이라 이 조문 대신 별표 4의 소방시설을 달아.') : F.joint ? r('info', `${F.nh}세대. 이 감지기에 더해 별표 4의 간이스프링클러와 연동형 감지기가 필요해.`) : r('warn', `${F.nh}가구. 집주인이 집마다 소화기와 감지기를 달아야 해.`),
  'hc-27': (p, d, F) => { const P = parkingFor(p, d), h = P.parts.find(x => x.name === '집'); return h ? r('info', `집 몫은 ${h.why}. 건물 전체로는 ${P.cars}대야(${P.tier} 기준).`) : r('ok', '집이 없어서 해당 없어. 가게는 200㎡마다 1대로 세.'); },
  'fire-b4': (p, d, F) => F.joint ? r('warn', `${F.nh}세대 빌라라서 간이스프링클러와 서로 연결된 감지기를 꼭 달아.`) : r('info', `${kindName(p)}는 간이스프링클러가 크기만으로 걸리지 않아. 소화기와 경보설비는 법규 판정표를 봐.`),
  'fire-b2': (p, d, F) => F.joint ? r('info', `집 넓이 합계 ${n(F.homeArea)}㎡라 소방법에서는 ${F.homeArea > 660 ? '연립주택' : '다세대주택'}이야.`) : r('ok', '공동주택이 아니라 해당 없어.'),
  'cond-56': (p, d, F) => F.joint ? r('warn', `${many(F)}을 한꺼번에 등록해. 사용승인 날부터 한 달을 달력에 적어.`.replace('채을', '채를')) : r('ok', '한 사람 소유 건물이라 일반건축물대장이야.'),
  'rent-5': (p, d, F) => F.nh ? r('info', `${many(F)}. 세를 놓을 거면 세무사와 계산한 뒤에 골라.`) : r('ok', '세놓을 집이 없어.')
};
const ONLY = ['hc-27', 'fire-b4', 'fire-b2', 'fire-7', 'cia-36', 'kind-multi', 'kind-joint', 'kind-shop', 'dec-34-2', 'dec-53', 'hc-14', 'esc-15-2', 'esc-18-2', 'easy-b1', 'cond-1', 'cond-56', 'rent-5'];
const pick = id => (p, d) => isComplex(p) ? USE[id] ? USE[id](p, d, useFacts(p, d), permitPath(p, d)) : BASE[id]?.(p, d) ?? null : BASE[id] ? BASE[id](p, d) : ONLY.includes(id) ? r('ok', id === 'esc-18-2' ? '한 집만 사는 단독주택은 보통 안 챙기지만 법 문장에서 빼 준다는 말은 못 찾았어. 2층부터 길 쪽 창 하나를 크게 내면 안전해.' : '한 집만 사는 단독주택이라 해당 없어. 다가구, 빌라, 가게로 바꾸면 다시 봐.') : null;
export const MINE = Object.fromEntries([...new Set([...Object.keys(BASE), ...Object.keys(USE), ...ONLY])].map(id => [id, pick(id)]));
