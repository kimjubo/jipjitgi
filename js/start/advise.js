// 시작 도우미 계산: 답 → 땅 값 채우기 + 견본 추천. DOM 없음.
import { defaultProject, derive, PYEONG } from '../core/model.js';
const clone = o => JSON.parse(JSON.stringify(o));
/* 시·도 → 단열 지역(건축물의 에너지절약설계기준 지역 구분).
 * 확인일 2026-12-30: 별표 원문 표는 접속이 안 돼 대조하지 못했다. 그래서 화면에 "확인 필요"로 표시한다. */
const M1 = '중부1', M2 = '중부2', S = '남부';
export const REGIONS = {
  서울: M2, 인천: M2, 대전: M2, 세종: M2, 충남: M2, 전북: M2, 부산: S, 대구: S, 울산: S, 광주: S, 전남: S, 제주: '제주',
  경기: [['연천·포천·가평·남양주·의정부·양주·동두천·파주', M1], ['그 밖의 경기', M2]],
  강원: [['고성·속초·양양·강릉·동해·삼척(바닷가)', M2], ['그 밖의 강원', M1]],
  충북: [['제천', M1], ['그 밖의 충북', M2]],
  경북: [['봉화·청송', M1], ['울진·영덕·포항·경주·청도·경산', S], ['그 밖의 경북', M2]],
  경남: [['거창·함양', M2], ['그 밖의 경남', S]]
};
export const REGION_ORDER = ['서울', '인천', '경기', '강원', '대전', '세종', '충북', '충남', '전북', '전남', '광주', '경북', '대구', '경남', '부산', '울산', '제주'];
export function climateOf(a) { const r = REGIONS[a.sido]; return !r ? null : Array.isArray(r) ? r[+a.sub]?.[1] || null : r; }
export const PY_BY_FAMILY = { 1: 15, 2: 20, 3: 25, 4: 30, 5: 35 }, BEDS_BY_FAMILY = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 };
export const GUESS_ZONE = '계획관리지역';
export const blank = p => ({ family: 3, py: 25, floors: 0, budget: 0, sido: '', sub: '', zone: '', admin: p?.site.admin || '', sitePy: '', system: '목구조', pyTouched: false });

/** 답을 프로젝트에 적는다(p 를 직접 고침). house 를 주면 평면도 바꾼다 */
export function applyAnswers(p, a, house, M, today = new Date()) {
  const s = p.site, cl = climateOf(a); if (cl) s.climate = cl;
  s.zone = a.zone || (p.meta.sample ? GUESS_ZONE : s.zone);
  if (a.admin) { s.admin = a.admin; s.eupmyeon = a.admin !== '동'; }
  if (+a.sitePy > 0) { const A = +a.sitePy * PYEONG * 1e6, W = Math.round(Math.sqrt(A * 1.1) / 100) * 100, H = Math.round(A / W / 10) * 10; s.poly = [[0, 0], [W, 0], [W, H], [0, H]]; s.roads = s.roads.length ? [{ ...s.roads[0], edge: 0 }] : []; }
  if (house) p.house = clone(house);
  p.house.system = a.system || p.house.system;
  if (a.sido) p.ext.budget = { ...(p.ext.budget || {}), region: /서울|경기|인천/.test(a.sido) ? '수도권' : '비수도권' };
  p.ext.start = { answers: clone(a), zoneUnknown: !a.zone && !!p.meta.sample, zoneGuess: s.zone, at: today.toISOString().slice(0, 10) };
  center(p, M); p.meta.sample = false;
}
function center(p, M) {
  const d = derive(p); if (!d.footprint.length) return;
  try { const pos = M?.geo?.autoPlace?.(p, d, { sun: /전용주거|일반주거/.test(p.site.zone), cars: d.areas.gross > 50 ? 1 : 0 }); if (pos) { p.house.pos = pos; return; } } catch (e) { console.warn('집 자리 자동 계산 실패', e); }
  const xs = d.footprint.flatMap(r => [r.x, r.x + r.w]), ys = d.footprint.flatMap(r => [r.y, r.y + r.h]), px = p.site.poly.map(v => v[0]), py = p.site.poly.map(v => v[1]), mid = v => (Math.min(...v) + Math.max(...v)) / 2;
  p.house.pos = { x: Math.round(mid(px) - mid(xs)), y: Math.round(mid(py) - mid(ys)) };
}
export const beds = d => d.floors.flatMap(f => f.rooms).filter(r => r.type === 'bed' || r.type === 'master').length;
export const baths = d => d.floors.flatMap(f => f.rooms).filter(r => r.type === 'bath').length;

/** 모든 견본에 답을 적용해 기하까지 계산 */
function candidates(base, a, M) {
  const list = M.templates?.TEMPLATES?.length ? M.templates.TEMPLATES : [{ id: 'base', name: '기본 1층집', desc: '침실 2, 욕실 2, 남향 거실', house: defaultProject().house }], rows = [];
  for (const t of list) try {
    const p = clone(base); applyAnswers(p, a, t.house, M); const d = derive(p), py = d.areas.gross / PYEONG;
    if (py) rows.push({ t, p, d, py, beds: beds(d), baths: baths(d), floors: d.floors.filter(f => f.rooms.length).length });
  } catch (e) { console.warn('견본 계산 실패', t.id, e); }
  return rows;
}
const needBeds = a => BEDS_BY_FAMILY[Math.min(5, a.family)] || 2;
/** 답에 가까운 순서 */
function rank(rows, a) {
  const need = needBeds(a), score = r => Math.abs(r.py - a.py) / a.py * 100 + Math.max(0, need - r.beds) * 25 + Math.max(0, r.beds - need - 1) * 6 + (a.floors && r.floors !== a.floors ? 45 : 0);
  return rows.map(r => [score(r), r]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
}
/** 시작 화면과 같은 계산으로 돈(원)과 공사 기간(개월). 못 구하면 null */
function priced(r, M) {
  if (r.cost !== undefined) return r;
  r.cost = r.months = null;
  try { const b = M.boq.computeBOQ(r.p, r.d); r.cost = M.cost.computeCost(r.p, r.d, M.boq.applyPrices ? M.boq.applyPrices(b, r.p.ext?.materials?.prices || {}) : b).total; } catch (e) { console.warn('견본 비용 실패', e); }
  try { r.months = M.schedule.summarize(M.schedule.computeSchedule(r.p, r.d, { ignoreRecords: true })).buildDays / 30.4; } catch (e) { console.warn('견본 기간 실패', e); }
  return r;
}
/** 질문 도중 쓰는 어림. near(a)=추천 1순위와 같은 견본 {t, py, cost, months}, within(a, won)=그 돈으로 되는 제일 큰 견본. 땅·뼈대 답이 바뀔 때만 다시 계산 */
export function estimator(base, M) {
  let key = '', rows = [];
  const get = a => { const k = JSON.stringify([a.sido, a.sub, a.zone, a.admin, a.sitePy, a.system]); if (k !== key) { key = k; rows = candidates(base, a, M); } return rows; };
  return { near: a => { const r = rank(get(a), a)[0]; return r ? priced(r, M) : null; },
    within: (a, won) => get(a).filter(r => (!a.floors || r.floors === a.floors) && priced(r, M).cost && r.cost <= won).sort((x, y) => y.py - x.py)[0] || null };
}

/** 답에 맞는 견본 n개. [{t, p, d, py, beds, cost, months, fails, notes}] */
export function recommend(base, a, M, n = 3) {
  const need = needBeds(a);
  return rank(candidates(base, a, M), a).slice(0, n).map(r => {
    const { cost } = priced(r, M); let fails = []; try { fails = M.rules.checkRules(r.p, r.d).filter(x => x.status === 'fail'); } catch (e) { console.warn('견본 법규 실패', e); }
    const notes = [], diff = Math.round(r.py - a.py);
    if (Math.abs(diff) >= 2) notes.push(['info', `원한 크기보다 ${Math.abs(diff)}평 ${diff > 0 ? '커' : '작아'}`]); if (r.beds < need) notes.push(['warn', `침실이 ${need - r.beds}개 모자라`]); if (a.floors && r.floors !== a.floors) notes.push(['warn', `${r.floors}층이야`]);
    if (a.budget && cost) notes.push(cost > a.budget ? ['warn', '예산 넘음', cost - a.budget] : ['ok', '예산 안']); if (fails.length) notes.push(['fail', `법규 위반 ${fails.length}개: ${fails[0].title}`]);
    return { ...r, need, fails, notes };
  });
}
