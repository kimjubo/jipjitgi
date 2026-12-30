// 도면 묶음. allSheets(project, d) → [{id,no,title,scale,w:420,h:297,svg}]
// 한 분야가 계산 중 실패해도 나머지 도면은 나온다. 실패 내용은 sheetErrors() 로 확인.
import * as site from './site.js';
import * as plans from './plans.js';
import * as elevations from './elevations.js';
import * as sections from './sections.js';
import * as details from './details.js';
import * as schedules from './schedules.js';
import * as structure from './structure.js';
import * as mep from './mep.js';

const PARTS = [['평면도', plans], ['입면도', elevations], ['단면도', sections], ['상세도', details], ['창호·마감표', schedules], ['구조도', structure], ['설비도', mep]];
const ORDER = ['A', 'D', 'S', 'M', 'P', 'E', 'F', 'G', 'C', 'L']; // 건축 → 상세 → 구조 → 기계·위생 → 전기 → 기타
let errors = [];
/** 마지막 allSheets 에서 실패한 분야 [{name, message}] */
export const sheetErrors = () => errors;

const rank = s => { const i = ORDER.indexOf(String(s.no)[0]); return i < 0 ? ORDER.length : i; };
const byNo = (a, b) => rank(a) - rank(b) || String(a.no).localeCompare(String(b.no), 'en', { numeric: true });

export function allSheets(project, d) {
  errors = [];
  const run = (name, fn) => {
    try { return (fn() || []).filter(s => s && s.svg); }
    catch (e) { console.error(`도면 실패: ${name}`, e); errors.push({ name, message: String(e?.message || e) }); return []; }
  };
  const rest = PARTS.flatMap(([name, m]) => run(name, () => m.sheets(project, d))).sort(byNo);
  // 도면목록표에 나머지 도면 번호가 들어가야 해서 표지 쪽은 마지막에 만든다
  const out = [...run('표지·배치도', () => site.sheets(project, d, rest)), ...rest].sort(byNo), seen = new Map();
  return out.map(s => { // id가 겹치면 화면에서 선택이 꼬이므로 유일하게
    const n = (seen.get(s.id) || 0) + 1; seen.set(s.id, n); return n > 1 ? { ...s, id: `${s.id}-${n}` } : s;
  });
}
