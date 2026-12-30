// 땅과 예산 답을 프로젝트에 적는 계산. DOM 없음.
import { derive, PYEONG } from '../core/model.js';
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
export const GUESS_ZONE = '계획관리지역';
export const blank = p => ({ budget: 0, sido: '', sub: '', zone: '', admin: p?.site.admin || '', sitePy: '', system: p?.house.system || '목구조' });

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
