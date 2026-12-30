// 공사 중 자금 계획: 내 돈을 먼저 쓰고 모자란 만큼만 대출을 나눠 받는다. 순수 함수, DOM 없음. 금액은 모두 원.
const MONTH = 30.4, num = v => Number.isFinite(+v) ? Math.max(0, +v) : 0;

/** 공사(준비·허가·사용승인 빼고)가 끝나는 달 'YYYY-MM' */
export function lastWorkMonth(tasks) {
  const t = (tasks || []).filter(x => !['prep', 'permit', 'approval'].includes(x.stage)).reduce((a, b) => !a || b.end > a.end ? b : a, null);
  return t ? `${t.end.getFullYear()}-${String(t.end.getMonth() + 1).padStart(2, '0')}` : null;
}

/** 월별 지출에 한 줄을 더한다(원본은 그대로). 빼는 돈이면 그달부터 앞달로 거슬러 가며 0원까지만 뺀다 */
export function addToFlow(flow, key, name, amount) {
  if (!flow.length || !amount) return flow;
  const out = flow.map(m => ({ ...m, items: [...m.items] })), found = out.findIndex(m => m.key === key);
  for (let i = found < 0 ? out.length - 1 : found, left = amount; i >= 0 && left; i--) { const v = left > 0 ? left : -Math.min(-left, out[i].amount); if (v) { out[i].amount += v; out[i].items.push({ name, amount: v }); left -= v; } }
  return out;
}

/**
 * fundPlan({flow, own, limit, rate, first}) — flow=[{key, amount}], own=내 돈, limit=빌릴 수 있는 돈, rate=연 이자율(%), first=첫 달에 미리 받는 돈
 * 이자는 지난달 말 잔액에 붙어 이번 달에 나간다. 원금은 공사 중에 안 갚는다고 본다.
 * → { rows:[{key, amount, interest, need, got, cash, draw, miss, left, balance, short}], interest, balance, left, spare, short, start, broke }
 *   got=미리 받은 돈, cash=통장에서 낸 돈, draw=그달 새로 빌린 돈, miss=그달 모자란 돈, left=통장에 남은 돈, short=모자란 돈 누적, spare=남은 돈+아직 안 빌린 한도
 */
export function fundPlan({ flow, own = 0, limit = 0, rate = 0, first = 0 }) {
  own = num(own); limit = num(limit); const r = num(rate) / 1200; let left = own, balance = 0, short = 0;
  const rows = flow.map((m, i) => {
    const interest = balance * r, need = m.amount + interest, got = i ? 0 : Math.min(num(first), limit); left += got; balance += got;
    const cash = Math.min(left, need); left -= cash;
    const draw = Math.min(limit - balance, need - cash); balance += draw;
    let miss = need - cash - draw; if (miss < .5) miss = 0; short += miss;
    return { key: m.key, amount: m.amount, interest, need, got, cash, draw, miss, left, balance, short };
  });
  return { rows, interest: rows.reduce((s, x) => s + x.interest, 0), balance, left, short, spare: left + limit - balance, start: rows.find(x => x.got + x.draw >= .5) || null, broke: rows.find(x => x.miss) || null };
}
/** 끝까지 가려면 빌려야 하는 돈(공사 중 이자 포함). reserve=예비비처럼 끝에 따로 챙길 돈 */
export function loanNeeded({ flow, own, rate, first = 0, reserve = 0 }) {
  if (!flow.length) return 0; const p = fundPlan({ flow: flow.map((m, i) => i === flow.length - 1 ? { ...m, amount: m.amount + num(reserve) } : m), own, rate, first, limit: Number.MAX_SAFE_INTEGER });
  return Math.max(0, p.balance - p.left); // 미리 받아 놓고 안 쓴 돈은 안 빌려도 되는 돈
}

/** 한 달 늦을 때마다 나가는 현장 유지비 → [{id, name, month, whole}]. whole=달 단위로 빌려서 하루만 넘겨도 한 달치 */
export function upkeep(cost, boq) {
  const run = cost.groups.find(g => g.id === 'manage')?.items.find(i => i.id === 'running'), out = [];
  if (run?.amount > 0 && cost.months > 0) out.push({ id: run.id, name: run.name, month: run.amount / cost.months, whole: false });
  // 도급이면 임대료는 업체가 낸다
  if (cost.options.mode === '직영') for (const id of ['tmp-toilet', 'tmp-container']) { const i = boq.find(x => x.id === id); if (i?.price > 0 && !cost.options.later.includes(id)) out.push({ id, name: i.name, month: i.price * 1.1, whole: true }); }
  return out;
}
/** 날수만큼 늦어질 때 더 드는 돈. balance=그때 대출 잔액 → {days, interest, site, total} */
export function delayCost(days, { balance = 0, rate = 0, keep = [] }) {
  const interest = num(balance) * num(rate) / 100 * days / 365, months = days / MONTH, site = keep.reduce((s, k) => s + k.month * (k.whole ? Math.ceil(months) : months), 0);
  return { days, interest, site, total: interest + site };
}
