// checkRules가 다루지 않는 조문을 지금 프로젝트 숫자에 대입한다. id → {status, text}
import { hasLift } from '../engine/lift.js';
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

export const MINE = {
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
