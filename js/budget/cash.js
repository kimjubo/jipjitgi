// 자금 흐름: 공정표 날짜에 돈 나갈 일을 얹어 월별로 묶는다. 순수 함수.
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const monthName = k => { const [y, m] = k.split('-'); return `${y.slice(2)}년 ${+m}월`; };
/** 도급 대금 나눠 내는 표. 일이 끝난 만큼만 낸다 */
export const PAY = [['계약금', 10, ['p_quote']], ['기초 끝', 20, ['f_strip', 'f_cure']], ['지붕 끝', 25, ['rf_gutter', 'rf_cover', 'rf_mem']], ['외장 끝', 20, ['e_unscaf', 'e_seal']], ['마감 끝', 15, ['x_clean']], ['사용승인 뒤 잔금', 10, ['z_apply']]];
// 간접비·세금이 나가는 작업. 앞에서부터 있는 것
const WHEN = { design: ['p_arch'], struct: ['p_struct'], soil: ['p_soil'], civilplan: ['p_arch'], approve: ['z_docs'], fee: ['a_apply'], farm: ['a_apply'], forest: ['a_apply'], restore: ['a_apply'], bond: ['a_apply'], kepco: ['v_elec'], water: ['v_water'], sewer: ['v_sewer'], sanjae: ['a_insure'], goyong: ['a_insure'], car: ['s_fence'], manager: ['a_start'], tools: ['s_mark'], acq: ['z_tax'], edu: ['z_tax'], rural: ['z_tax'], jimok: ['z_tax'], reg: ['z_reg'] };

/** → [{key, amount, items:[{name, amount}]}] 월 순서, 빈 달도 채움. 합계 = 총액 - 예비비 */
export function cashFlow(cost, boq, tasks, orderPlan) {
  if (!tasks?.length || !cost.direct) return [];
  const by = new Map(tasks.map(t => [t.id, t])), months = new Map(), self = cost.options.mode === '직영', last = tasks.reduce((a, b) => b.end > a.end ? b : a).end;
  const put = (date, name, amount) => { if (!(amount > 0)) return; const k = key(date), m = months.get(k) || months.set(k, new Map()).get(k); m.set(name, (m.get(name) || 0) + amount); };
  const find = ids => (ids || []).map(i => by.get(i)).find(Boolean), ofStage = id => tasks.filter(t => t.stage === id && t.cal !== 'cure');
  const spread = (list, name, amount) => { const days = list.reduce((s, t) => s + t.days, 0); if (!days) return put(last, name, amount); list.forEach(t => put(t.end, name, amount * t.days / days)); };
  if (self) {
    const use = boq.filter(i => !cost.options.later.includes(i.id)), done = new Set();
    try { orderPlan(tasks, use).forEach(g => g.items.forEach(i => { done.add(i.id); put(g.order, '자재', i.amount * 1.1); })); } catch (e) { console.warn('주문일 계산 실패', e); }
    use.filter(i => !done.has(i.id)).forEach(i => put(ofStage(i.stage)[0]?.start || last, '자재', i.amount * 1.1));
    cost.groups.filter(g => g.kind === 'direct').forEach(g => spread(ofStage(g.id), g.name + ' 시공', g.labor * (1 + cost.laborVat)));
  } else {
    const ohp = cost.groups.find(g => g.id === 'manage').items.find(i => i.id === 'ohp'), sum = cost.groups.filter(g => g.kind === 'direct').reduce((s, g) => s + g.withVat, 0) + ohp.amount * (ohp.vat ? 1.1 : 1);
    PAY.forEach(([name, pct, ids]) => put(find(ids)?.end || last, '도급 ' + name, sum * pct / 100));
  }
  for (const g of cost.groups) if (!['direct', 'reserve'].includes(g.kind) && g.id !== 'vat') for (const i of g.items) {
    if (i.id === 'ohp') continue; const amount = i.amount * (i.vat ? 1.1 : 1);
    if (i.id === 'super') spread(['f_check', 'fr_check', 'i_check', 'z_apply'].map(x => by.get(x)).filter(Boolean).map(t => ({ ...t, days: 1 })), i.name, amount);
    else if (i.id === 'running') spread(tasks.filter(t => !['prep', 'permit', 'approval'].includes(t.stage) && t.cal !== 'cure'), i.name, amount);
    else put((find(WHEN[i.id]) || ofStage(i.stage)[0] || { end: last }).end, i.name, amount);
  }
  const ks = [...months.keys()].sort(); if (!ks.length) return [];
  const out = []; let [y, m] = ks[0].split('-').map(Number);
  for (let guard = 0; guard < 240; guard++) { const k = `${y}-${String(m).padStart(2, '0')}`, items = [...(months.get(k) || [])].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
    out.push({ key: k, amount: items.reduce((s, i) => s + i.amount, 0), items }); if (k === ks[ks.length - 1]) break; if (++m > 12) { m = 1; y++; } }
  return out;
}

/** 대출 상환. method: 원리금균등 | 원금균등 | 만기일시. grace=거치(이자만 내는 달 수) */
export function loanPlan({ amount, rate, months, grace = 0, method = '원리금균등' }) {
  const r = rate / 1200, rows = []; let left = Math.max(0, amount || 0); months = Math.max(1, Math.round(months || 1)); grace = Math.min(Math.max(0, Math.round(grace)), months - 1);
  const n = months - grace, flat = r ? left * r / (1 - (1 + r) ** -n) : left / n, each = left / n;
  for (let i = 1; i <= months; i++) { const interest = left * r; let principal = i <= grace ? 0 : method === '만기일시' ? (i === months ? left : 0) : method === '원금균등' ? each : flat - interest; principal = Math.min(left, principal); left -= principal; rows.push({ i, interest, principal, pay: interest + principal, left: Math.max(0, left) }); }
  return { rows, interest: rows.reduce((s, x) => s + x.interest, 0), first: rows[0].pay, peak: method === '만기일시' ? rows[0].pay : Math.max(...rows.map(x => x.pay)), year: rows.slice(grace, grace + 12).reduce((s, x) => s + (method === '만기일시' ? x.interest : x.pay), 0) };
}
/** 한도 두 개 중 작은 값. LTV=담보값 대비, DSR=소득 대비 1년 갚는 돈 */
export function loanLimit({ value, ltv, income, other = 0, dsr = 40, stress = 0, rate, months, grace = 0 }) {
  const byValue = value * ltv / 100, room = Math.max(0, income * dsr / 100 - other), r = (rate + stress) / 1200, n = Math.max(1, months - grace), byIncome = income > 0 ? room / 12 * (r ? (1 - (1 + r) ** -n) / r : n) : null;
  return { byValue, byIncome, limit: byIncome == null ? byValue : Math.min(byValue, byIncome) };
}
