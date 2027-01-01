// 서류 화면이 쓰는 계산값 묶음. 다른 엔진이 없거나 실패해도 서류 체크는 돌아가야 한다.
import { permitPath, coverageArea, parkingFor } from '../engine/rules.js';
import { legalUse, unitText, floorUse } from '../engine/uses-rules.js';
import { useOf } from '../data/uses.js';
import { effectiveSite } from '../engine/sitegeo.js';
import { applyPrices, computeBOQ } from '../engine/boq.js';
import { STAGES } from '../data/stages.js';
import { docContext, judgeDocs } from '../data/docs.js';
import { fmt } from '../core/ui.js';
import { kdate } from './render.js';
export const INIT = { cond: {}, items: {}, forms: {} };
const NOISE = { site: ['터파기·장비 출입', '큰 소리, 먼지, 덤프트럭'], foundation: ['기초 콘크리트', '레미콘·펌프카 출입'], frame: ['골조 세우기', '망치·톱 소리, 크레인'], roof: ['지붕 작업', '망치·절단 소리'], exterior: ['외장 작업', '절단 소리, 자재 하차'], civil: ['바깥 포장·배관', '굴삭기, 덤프트럭'] };

let sched = null; const ready = import('../engine/schedule.js').then(m => { sched = m; }).catch(e => console.warn('공정표 없음', e));
export const loadContext = () => ready;
/** heavy=true면 자재·공정까지 계산(문서 만들 때만) */
export function makeContext(store, heavy = false) {
  const p = store.project, d = store.derived, e = store.ext('docs', INIT), pp = permitPath(p, d), base = docContext(p, d, pp, e.cond);
  const c = { ...base, p, d, items: e.items, docs: judgeDocs(base), cover: coverageArea(d), siteNet: Math.max(.01, effectiveSite(p.site)), park: parkingFor(p, d).cars, use: useOf(p).name, legal: legalUse(p, d), units: unitText(p, d), floorUse: f => floorUse(p, d, f), start: '', end: '', noisy: [], boq: [], wheres: [], stages: [] };
  if (!heavy) return c;
  try { c.boq = applyPrices(computeBOQ(p, d), store.ext('materials', { prices: {} }).prices); c.wheres = [...new Set(c.boq.filter(b => b.orderQty > 0).map(b => b.where))]; c.stages = STAGES.filter(s => c.boq.some(b => b.stage === s.id)).map(s => [s.id, s.name]); } catch (x) { console.warn('자재 계산 실패', x); }
  try { if (sched) { const ts = sched.computeSchedule(p, d), of = id => ts.filter(t => t.stage === id), lo = a => new Date(Math.min(...a.map(t => +t.start))), hi = a => new Date(Math.max(...a.map(t => +t.end)));
    const site = of('site'), work = ts.filter(t => !['prep', 'permit', 'approval'].includes(t.stage)); if (site.length) c.start = fmt.iso(lo(site)); if (work.length) c.end = fmt.iso(hi(work));
    c.noisy = Object.entries(NOISE).filter(([id]) => of(id).length).map(([id, [n, why]]) => [n, `${kdate(fmt.iso(lo(of(id))))} ~ ${kdate(fmt.iso(hi(of(id))))}`, why]); } } catch (x) { console.warn('공정 계산 실패', x); }
  return c;
}
