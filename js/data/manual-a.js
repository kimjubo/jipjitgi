// 시공 매뉴얼 A: prep, permit, site, foundation, frame, roof (window 이후는 manual-b.js)
// step.system = 해당 구조방식 배열(없으면 공통), step.roof = 해당 지붕 모양 배열(없으면 공통). inspect 항목도 같은 규칙.
// id는 '단계.이름'으로 고정: 체크 저장 키로 써도 순서가 바뀌어 깨지지 않는다. inspect는 질문이 키.
import prep from './manual-a/prep.js';
import permit from './manual-a/permit.js';
import site from './manual-a/site.js';
import foundation from './manual-a/foundation.js';
import frame from './manual-a/frame.js';
import roof from './manual-a/roof.js';

// 근거 모양: {what, basis, name, url, note, verified, asOf}. name은 manual-b와 같은 칸
const source = s => ({ name: `${s.what} (${s.basis})`, ...s });
const withIds = m => ({ ...m, sources: m.sources.map(source), steps: m.steps.map(s => ({ ...s, id: `${m.stage}.${s.id}` })) });
export const MANUAL_A = [prep, permit, site, foundation, frame, roof].map(withIds);
/** 이 집에 해당하는 항목만: fits(step, project.house.system, project.house.roof.type) */
export const fits = (item, system, roofType) => (!item.system || !system || item.system.includes(system)) && (!item.roof || !roofType || item.roof.includes(roofType));
export default MANUAL_A;
