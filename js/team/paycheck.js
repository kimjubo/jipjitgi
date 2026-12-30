// 준 돈과 실제 공정률 견주기. 순수 함수.
// 공정률은 '일한 날수' 비율이라 돈 비율과 바로 빼면 안 된다(뼈대는 며칠 안 걸려도 자재값이 커서 기본 지급표대로만 줘도 돈이 앞선다).
// 그래서 기본 지급표의 각 시점까지 꼭 끝나야 하는 일이 공정률 몇 %인지 구해 두고, 실제 공정률이 거기 닿은 시점까지의 몫만 '줘도 되는 돈'으로 본다.
import { actualProgress, hasRecords, weightOf } from '../engine/progress.js';
import { PAYPLAN } from './compare.js';

const SCOPE = { earth: /^(s_mark|s_dig|s_base|f_)/, frame: /^(fr_(?!scaf)|rf_truss)/, roof: /^rf_(?!truss)/, ext: /^(i_wrap|i_ext|e_batten|e_clad|e_seal)/, elec: /^(m_elec|m_net|x_light)/, plumb: /^(f_pipe|m_vent|m_plumb|m_press|n_heat|x_boiler|x_bath)/, insul: /^(i_cav|i_vapor|i_seal|n_gyp|n_wood|n_stair|x_door)/, wet: /^(n_wp|n_mortar|x_tile)/, finish: /^(x_paper|x_floor)/, civil: /^(v_sewer|v_drain|v_pave|v_fence)/ };
const SKIP = { window: '창은 공장에서 만들어 오는 물건이라 현장 진도로 못 재. 창이 도착했는지, 물이 안 새는지 보고 줘.', furn: '가구는 공장에서 만들어 오는 물건이라 현장 진도로 못 재. 도면대로 왔는지 보고 줘.', temp: '비계는 빌려 쓰는 거라 현장 진도로 못 재. 설치한 날과 해체한 날을 보고 줘.', lift: '엘리베이터는 공장에서 만들어 오는 물건이라 현장 진도로 못 재. 설치검사 합격증을 보고 잔금을 줘.' };
/** 그 계약에 드는 작업만. 집 전체면 전부 */
export const tradeTasks = (tasks, trade) => trade === 'all' ? tasks : SCOPE[trade] ? tasks.filter(t => SCOPE[trade].test(t.id)) : [];
const HALF = [0, 50, 100, 100]; // 공정표에 그 시점 작업이 없는 공종(콘크리트·조적 골조도)의 지급표: 계약금, 절반 끝, 다 끝, 잔금
/** 기본 지급표 → [{need 그때 최소 공정률, cum 그때까지 줄 몫 %}] */
export function paySteps(tasks, trade) {
  // 그 시점 작업(예: 지붕 끝)이 끝나려면 꼭 먼저 끝나야 하는 일만 센다. 날짜로 세면 다른 일이 늦어졌을 때 제때 준 돈도 앞선 걸로 나온다
  const mine = tradeTasks(tasks || [], trade), by = new Map((tasks || []).map(t => [t.id, t])), all = mine.reduce((s, t) => s + weightOf(t), 0); let cum = 0, top = 0;
  const upTo = (ids, i) => { const at = ids.find(id => by.has(id)); if (!at) return HALF[i] ?? 100; const seen = new Set(), go = id => { if (!seen.has(id) && by.has(id)) { seen.add(id); by.get(id).deps.forEach(go); } }; go(at); return all ? mine.reduce((s, t) => s + (seen.has(t.id) ? weightOf(t) : 0), 0) / all * 100 : 0; };
  return (PAYPLAN[trade] || PAYPLAN.etc).map((r, i) => ({ need: top = Math.max(top, !['all', 'earth', 'frame'].includes(trade) ? HALF[i] : i ? upTo(r.tasks, i) : 0), cum: cum += r.pct }));
}
const SLACK = 2; // %p. 작은 일 하나 표시를 빼먹은 정도는 봐준다

/** → {skip} 또는 {level:'none'|'ok'|'warn'|'fail', paidPct, actual, allowed, over(%p), overAmount(원), recorded}. total·paid 는 변경분까지 넣은 원 */
export function payProgress({ trade, tasks, records, total, paid, date }) {
  if (SKIP[trade]) return { skip: SKIP[trade] };
  const mine = tradeTasks(tasks, trade); if (!mine.some(t => weightOf(t) > 0) || !(total > 0)) return { skip: '공정표에 이 일이 없거나 계약금액이 0이라 견줄 수 없어.' };
  const actual = actualProgress(mine, records, date), paidPct = paid / total * 100, allowed = Math.max(...paySteps(tasks, trade).filter(x => x.need <= actual + SLACK).map(x => x.cum)), over = Math.max(0, paidPct - allowed);
  return { actual, paidPct, allowed, over, overAmount: Math.round(over / 100 * total), recorded: hasRecords(records), level: !paid ? 'none' : over > 10 ? 'fail' : over > .5 ? 'warn' : 'ok' };
}
