// 공정률: 계획 대 실제. 화면 없이 도는 순수 함수. tasks 는 computeSchedule() 결과, records 는 ext.schedule.records
//
// 무게 = 처음 계획한 작업 일수(planDays). 돈이 아니라 일하는 날로 재는 어림이라 감리·은행이 쓰는 기성률과 다를 수 있다.
// - 양생·건조·공장 제작·물 채우기(cal 'cure')와 관청 처리(cal 'office')는 0. 현장에서 사람이 일하는 날이 아니라 기다리는 날이라, 넣으면 손 안 대도 공정률이 오른다.
// - 준비·인허가·승인 단계도 0. 공정률은 "공사"가 얼마나 됐는지다. 설계 기간을 넣으면 땅도 안 팠는데 수십 %가 나와 공사비를 미리 주게 된다.
// - 무게는 실제로 며칠 걸렸는지와 상관없이 고정이다. 늦어진 작업이 무거워지면 늦을수록 공정률이 올라간다.
import { dn, toDate, parseDay } from './schedule-calendar.js';
import { STAGES } from '../data/stages.js';
const PAPER = new Set(['prep', 'permit', 'approval']), clamp = v => Math.min(1, Math.max(0, v)), dayNo = d => d == null ? dn(new Date()) : typeof d === 'string' ? parseDay(d) ?? dn(new Date()) : dn(d);
export const LATE_LIMIT = 5; // %p. 이보다 더 늦으면 경고
export const weightOf = t => PAPER.has(t.stage) || (t.cal && t.cal !== 'work') ? 0 : Math.max(0, +(t.planDays ?? t.days) || 0);

/** 그날 저녁까지 계획대로라면 끝났을 몫 0~1. 작업 안에서는 날마다 고르게 나간다고 본다 */
function planPart(t, n) { const a = dn(t.planStart ?? t.start), b = dn(t.planEnd ?? t.end); return clamp((n - a + 1) / (b - a + 1)); }
/** 그날 저녁까지 실제로 한 몫 0~1. 끝냄 기록이 없으면 며칠이 지났든 하루치를 남긴다(다 됐다고 넘겨짚지 않는다) */
function donePart(t, r, n) {
  const s = parseDay(r?.start), e = parseDay(r?.end);
  if (e != null) return n >= e ? 1 : s == null || n < s ? 0 : clamp((n - s + 1) / (e - s + 1));
  if (s == null || n < s) return 0;
  const plan = dn(t.planEnd ?? t.end) - dn(t.planStart ?? t.start) + 1, base = +t.planDays || 0, span = Math.max(1, Math.round(plan * (+r.days > 0 && base ? +r.days / base : 1)) + Math.max(0, +r.delay || 0));
  return Math.min(n - s + 1, span - 1) / span;
}
const percent = (tasks, part) => { let all = 0, got = 0; for (const t of tasks || []) { const w = weightOf(t); all += w; got += w && w * part(t); } return all ? got / all * 100 : 0; };
const recOf = (t, records) => records ? records[t.id] : t.record;

/** 계획 공정률 0~100. date: Date | 'YYYY-MM-DD' | 없으면 오늘 */
export function plannedProgress(tasks, date) { const n = dayNo(date); return percent(tasks, t => planPart(t, n)); }
/** 실제 공정률 0~100. records[id] = {start, end, delay, days} */
export function actualProgress(tasks, records, date) { const n = dayNo(date); return percent(tasks, t => donePart(t, recOf(t, records), n)); }

export const hasRecords = records => Object.values(records || {}).some(r => r && !r.skip && (r.start || r.end));

/**
 * 늦어지게 만든 작업 → [{id, name, days(처음 계획보다 늦은 날), critical}]. 앞 작업은 다 끝났는데 저만 밀린 것만 고른다.
 * 뒤에서 기다리는 작업은 까닭이 아니라 결과라서 뺀다. 양생·관청 처리도 막고 있으면 까닭이 되니 무게 0이어도 넣는다. 주공정 먼저, 많이 늦은 순
 */
export function lateCauses(tasks, records, date) {
  const n = dayNo(date), done = t => donePart(t, recOf(t, records), n) >= 1, open = new Set(tasks.filter(t => !done(t)).map(t => t.id));
  return tasks.filter(t => open.has(t.id) && dn(t.planStart ?? t.start) <= n && !(t.deps || []).some(x => open.has(x)))
    .map(t => ({ id: t.id, name: t.name, days: dn(t.end) - dn(t.planEnd ?? t.end), critical: !!t.critical })).filter(c => c.days > 0).sort((a, b) => b.critical - a.critical || b.days - a.days);
}

/** 오늘 숫자 → {plan, actual, gap(실제-계획 %p), late, causes}. 0.1 단위로 맞춰 화면 숫자끼리 뺄셈이 맞는다 */
export function progressNow(tasks, records, date) {
  const r1 = v => Math.round(v * 10) / 10, plan = r1(plannedProgress(tasks, date)), actual = r1(actualProgress(tasks, records, date)), gap = r1(actual - plan);
  return { plan, actual, gap, late: gap < -LATE_LIMIT, causes: lateCauses(tasks, records, date) };
}

/** 공종(단계)별 → [{id, name, plan, actual, weight}]. 공사 일수가 없는 단계는 뺀다 */
export function stageProgress(tasks, records, date) {
  return STAGES.map(s => { const ts = tasks.filter(t => t.stage === s.id); return { id: s.id, name: s.name, weight: ts.reduce((k, t) => k + weightOf(t), 0), plan: plannedProgress(ts, date), actual: actualProgress(ts, records, date) }; }).filter(s => s.weight > 0);
}

/** 누적 곡선 → {from, to, today, plan:[{n, v}], actual:[{n, v}]}. n=일 번호. 공사 첫날 전날(0%)부터 하루 한 점, 실제선은 오늘까지 */
export function progressCurve(tasks, records, date) {
  const ts = tasks.filter(t => weightOf(t) > 0); if (!ts.length) return null; const today = dayNo(date);
  const starts = ts.flatMap(t => [dn(t.planStart ?? t.start), parseDay(recOf(t, records)?.start) ?? Infinity, parseDay(recOf(t, records)?.end) ?? Infinity]), from = Math.min(...starts) - 1, to = Math.max(...ts.flatMap(t => [dn(t.planEnd ?? t.end), dn(t.end)])), plan = [], actual = [];
  for (let n = from; n <= to; n++) { const d = toDate(n); plan.push({ n, v: plannedProgress(ts, d) }); if (n <= today) actual.push({ n, v: actualProgress(ts, records, d) }); }
  return { from, to, today, plan, actual };
}

/** 예상 준공(사용승인)일 → {plan, forecast, slip, added}. extraDays=승인된 설계변경 일수(달력일로 더한다) */
export function finishForecast(tasks, extraDays = 0) {
  if (!tasks.length) return null; const t = tasks.find(t => t.id === 'z_apply') || tasks.reduce((a, b) => b.end > a.end ? b : a), added = Number.isFinite(+extraDays) ? Math.round(+extraDays) : 0;
  const p = dn(t.planEnd ?? t.end), f = dn(t.end) + added; return { plan: toDate(p), forecast: toDate(f), slip: f - p, added };
}
