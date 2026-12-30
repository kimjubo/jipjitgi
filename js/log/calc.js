// 일지 계산: DOM 없이. node로 시험할 수 있다.
import { TAX } from './data.js';
export const WD = '일월화수목금토';
export const monthOf = iso => iso.slice(0, 7);
export const dayLabel = iso => { const [y, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일 (${WD[new Date(y, m - 1, d).getDay()]})`; };
export const shift = (iso, n) => { const [y, m, d] = iso.split('-').map(Number), x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), x = new Date(y, m - 1 + n, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
export const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const num = v => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
export const heads = c => c.kind === 'daily' ? 1 : Math.max(1, num(c.n) || 1);
/** 한 줄의 돈 = 일당 × 공수(하루=1, 반나절=0.5) × 인원 */
export const pay = c => c.kind === 'family' ? 0 : Math.round(num(c.wage) * (num(c.unit) || 0) * heads(c));
export const hasDay = d => !!d && !!(d.work || d.trouble || d.next || d.weather || d.min || d.max || d.crew?.length || d.mats?.length || d.stages?.length || d.tasks?.length);
const ten = n => Math.floor(n / 10 + 1e-9) * 10; // 10원 미만 버림

/** days: [{amount}] 하루치 금액들. mode 'day'=매일 지급(하루마다 1,000원 판정) | 'month'=모아서 지급 */
export function taxOf(amounts, mode = 'day') {
  const per = amounts.map(a => Math.max(0, a - TAX.exempt) * TAX.rate * (1 - TAX.credit)), cut = t => t + 1e-6 < TAX.min ? 0 : ten(t);
  const parts = mode === 'day' ? per.map(cut) : [cut(per.reduce((s, t) => s + t, 0))];
  return { income: parts.reduce((s, t) => s + t, 0), local: parts.reduce((s, t) => s + ten(t * TAX.local), 0) };
}
/** 한 달 인건비 → {people(일용, 사람별), firms(업체 소속), family, total, warn} */
export function laborMonth(days, ym, mode = 'day') {
  const by = new Map(), firms = new Map(), warn = []; let family = 0, unnamed = 0, nowage = 0;
  for (const [date, d] of Object.entries(days)) { if (monthOf(date) !== ym) continue;
    for (const c of d.crew || []) {
      const u = num(c.unit); if (!u) continue;
      if (c.kind === 'family') { family += u * heads(c); continue; }
      if (c.kind === 'firm') { const k = c.trade || '기타', f = firms.get(k) || firms.set(k, { trade: k, units: 0, amount: 0 }).get(k); f.units += u * heads(c); f.amount += pay(c); continue; }
      const name = (c.name || '').trim(); if (!name) unnamed++; if (!num(c.wage)) nowage++;
      const k = name || '(이름 없음)', p = by.get(k) || by.set(k, { name: k, trades: new Set(), units: {}, amounts: {} }).get(k);
      if (c.trade) p.trades.add(c.trade); const dd = +date.slice(8); p.units[dd] = (p.units[dd] || 0) + u; p.amounts[dd] = (p.amounts[dd] || 0) + pay(c);
    } }
  const people = [...by.values()].map(p => { const am = Object.values(p.amounts), gross = am.reduce((s, a) => s + a, 0), t = taxOf(am, mode);
    return { ...p, trades: [...p.trades].join('·'), days: am.length, unitSum: Object.values(p.units).reduce((s, u) => s + u, 0), gross, ...t, net: gross - t.income - t.local }; }).sort((a, b) => b.gross - a.gross);
  if (unnamed) warn.push(`이름 없는 일용 ${unnamed}줄. 신고는 사람별이라 이름이 필요해.`); if (nowage) warn.push(`일당 빈 줄 ${nowage}개. 합계에서 빠졌어.`);
  const long = people.filter(p => p.days >= 8); if (long.length) warn.push(`${long.map(p => p.name).join(', ')}: 이번 달 8일 이상. 국민연금·건강보험 대상일 수 있으니 공단에 확인해.`);
  const s = k => people.reduce((a, p) => a + p[k], 0);
  return { people, firms: [...firms.values()].sort((a, b) => b.amount - a.amount), family, warn, total: { days: s('days'), units: s('unitSum'), gross: s('gross'), income: s('income'), local: s('local'), net: s('net') } };
}
/** 신고 기한 */
export const dueDates = ym => { const n = shiftMonth(ym, 1); return { work: `${n}-15`, tax: `${n}-${String(lastDay(n)).padStart(2, '0')}` }; };
export function laborRows(m, ym) {
  const L = lastDay(ym), dd = Array.from({ length: L }, (_, i) => i + 1);
  return [['이름', '주민등록번호(신고할 때 직접 입력)', '직종', '근로월', '근로일수', '공수', ...dd.map(d => d + '일'), '총지급액', '비과세소득', '소득세', '지방소득세', '실지급액'],
    ...m.people.map(p => [p.name, '', p.trades, ym, p.days, p.unitSum, ...dd.map(d => p.units[d] || ''), p.gross, 0, p.income, p.local, p.net]),
    ['합계', '', '', ym, m.total.days, m.total.units, ...dd.map(() => ''), m.total.gross, 0, m.total.income, m.total.local, m.total.net]];
}
/** 모든 칸에서 찾기. 띄어쓴 말은 전부 들어 있어야 함 */
export function searchDays(log, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const cap = {}; for (const p of Object.values(log.photos)) if (p.cap) (cap[p.date] ||= []).push(p.cap);
  return Object.entries(log.days).filter(([, d]) => hasDay(d)).concat(Object.keys(cap).filter(k => !hasDay(log.days[k])).map(k => [k, log.days[k] || {}]))
    .filter(([date, d]) => { const t = [date, dayLabel(date), d.weather, d.work, d.trouble, d.next, ...(d.tasks || []).map(x => x.name), ...(d.crew || []).flatMap(c => [c.name, c.trade]), ...(d.mats || []).flatMap(m => [m.name, m.qty, m.from]), ...(cap[date] || [])].join(' ').toLowerCase(); return words.every(w => t.includes(w)); })
    .sort((a, b) => a[0] < b[0] ? 1 : -1);
}
