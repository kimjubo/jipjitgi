// 견적을 같은 조건으로 맞춰 비교. 순수 함수. 금액은 원.
export const VAT = [['ex', '부가세 별도'], ['in', '부가세 포함'], ['none', '면세 계산서'], ['cash', '계산서 안 준대'], ['ask', '아직 몰라']];
export const MODE = [['all', '자재와 시공 다'], ['labor', '시공만(자재는 내가)']];
export const ST = [['ask', '안 물어봄'], ['in', '포함'], ['out', '빠짐']];
export const newQuote = (id, trade) => ({ id, trade, vendor: '', phone: '', date: '', until: '', mode: 'all', vat: 'ask', amount: null, deposit: null, items: {}, regNo: '', checks: {}, note: '', picked: false });
export const CHECKS = [['reg', '건설업 등록과 업종을 조회로 확인했어'], ['biz', '사업자 상태를 홈택스에서 확인했어'], ['site', '최근 현장을 직접 봤어'], ['paper', '수량과 규격이 적힌 견적서를 받았어'], ['insure', '산재보험을 누가 드는지 정했어']];
const sum = (a, f) => a.reduce((s, v) => s + f(v), 0), man = w => Math.round(w / 1e4).toLocaleString('ko-KR') + '만원';
/** 숫자를 적은 항목의 합. 하나도 없으면 null */
export const itemSum = q => { const v = Object.values(q.items || {}).filter(i => i.st === 'in' && i.amount > 0); return v.length ? sum(v, i => i.amount) : null; };

/**
 * normalize(견적, 기준) → 실제로 낼 돈(부가세까지)으로 맞춘다.
 * 맞춘 금액 = 업체가 부른 돈 + 빠지거나 안 물어본 일(우리 기준가) + 시공만 견적이면 자재비. 기준가에는 부가세 10%를 얹는다.
 */
export function normalize(q, base) {
  const said = q.amount > 0 ? q.amount : itemSum(q), st = i => q.items?.[i.k]?.st || 'ask';
  if (!said) return { said: null, paid: null, total: null, add: 0, base: base.total * 1.1, diff: null, out: [], ask: [], supply: null };
  const over = q.vat === 'ex' || q.vat === 'ask', paid = over ? said * 1.1 : said, supply = q.vat === 'in' ? said / 1.1 : said;
  const out = base.items.filter(i => st(i) === 'out'), ask = base.items.filter(i => st(i) === 'ask');
  const missing = sum([...out, ...ask], i => i.material + i.labor), mat = q.mode === 'labor' ? sum(base.items.filter(i => st(i) === 'in'), i => i.material) : 0;
  const add = (missing + mat) * 1.1, total = paid + add, ref = base.total * 1.1;
  const blind = ask.length > 0 && ask.length === base.items.length; // 뭐가 들어 있는지 하나도 모르면 비교하지 않는다
  return { blind, said, paid, supply, add, missing: missing * 1.1, material: mat * 1.1, total, base: ref, diff: ref > 0 ? total / ref - 1 : null, out, ask };
}

/** 견적 하나를 읽고 걸리는 점. [{level:'fail'|'warn'|'info', text}] */
export function warnings(q, base, trade, { today = '', others = [] } = {}) {
  const n = normalize(q, base), w = [], add = (level, text) => w.push({ level, text });
  if (!n.said) return [{ level: 'info', text: '금액을 넣으면 비교해 줄게.' }];
  const priced = i => i.material + i.labor > 0;
  if (n.blind) add('warn', '뭐가 들어 있는 값인지 하나도 안 골랐어. 고치기를 눌러 포함과 빠짐을 표시해야 비교돼.');
  if (n.out.length) add(n.out.some(priced) ? 'warn' : 'info', `빠진 일: ${n.out.map(i => priced(i) ? `${i.name} 약 ${man((i.material + i.labor) * 1.1)}` : i.name).join(', ')}. 따로 맡겨야 해.`);
  if (n.ask.length && !n.blind) add('warn', `안 물어본 일 ${n.ask.length}개. 답을 듣기 전까지 빠진 걸로 쳤어: ${n.ask.map(i => i.name).join(', ')}.`);
  if (n.blind) { /* 비교 불가 */ } else if (n.diff != null && n.diff < -.25) add('fail', `맞춘 금액이 기준보다 ${Math.round(-n.diff * 100)}% 싸. 규격이 낮거나, 나중에 추가비를 부를 수 있어. 왜 싼지 글로 받아.`);
  else if (n.diff != null && n.diff < -.12) add('warn', `기준보다 ${Math.round(-n.diff * 100)}% 싸. 자재 이름과 두께가 같은지 봐.`);
  else if (n.diff > .35) add('warn', `기준보다 ${Math.round(n.diff * 100)}% 비싸. 관리비·이윤 10~20%를 빼도 높아. 어느 항목이 큰지 물어봐.`);
  if (q.vat === 'ask') add('warn', `부가세를 안 물어봤어. 별도로 치고 ${man(n.said * .1)}을 더했어.`);
  if (q.vat === 'cash') add('fail', '계산서를 안 주면 공사비를 증명하기 어렵고, 하자 때 싸울 증거도 약해. 싸 보여도 피해.');
  if (q.vat === 'none') add('info', '면세는 등록 건설업자가 국민주택 규모(85㎡ 등) 이하 집을 지을 때 같은 조건이 있어. 면세 계산서를 받고, 업체 등록을 확인해.');
  const works = (n.supply || 0) + (q.mode === 'labor' ? n.material / 1.1 : 0);
  if (trade.reg === 'elec' && !q.checks?.reg) add('warn', '전기는 금액과 상관없이 전기공사업 등록업체여야 해. 등록증을 보고 표시해.');
  else if (trade.id === 'all' ? works >= 5e7 && !q.checks?.reg : trade.reg === true && works >= 1.5e7 && !q.checks?.reg) add('fail', `공사예정금액이 ${trade.id === 'all' ? '5,000만원' : '1,500만원'} 이상이면 건설업 등록업체여야 해. 자재를 내가 사 줘도 그 값을 합쳐서 봐. 등록을 조회하고 표시해.`);
  const s = itemSum(q); if (q.amount > 0 && s && Math.abs(s - q.amount) > q.amount * .02) add('warn', `항목을 더하면 ${man(s)}인데 총액은 ${man(q.amount)}이야. ${s > q.amount ? '할인인지' : '적히지 않은 항목이 있는지'} 물어봐.`);
  for (const i of base.items) { const v = q.items?.[i.k]; if (v?.st !== 'in' || !(v.amount > 0) || !priced(i)) continue; const ref = q.mode === 'labor' ? i.labor : i.material + i.labor; if (!ref) continue; const net = q.vat === 'in' ? v.amount / 1.1 : v.amount, r = net / ref;
    if (r < .5) add('warn', `${i.name}: ${man(net)}. 우리 기준 ${man(ref)}의 절반도 안 돼. 수량을 확인해.`); else if (r > 1.8 && net - ref > 3e5) add('warn', `${i.name}: ${man(net)}. 우리 기준 ${man(ref)}의 ${(Math.round(r * 10) / 10)}배. 규격이 다른지 물어봐.`); }
  if (q.deposit > 30) add('fail', `계약금 ${q.deposit}%. 일은 시작도 안 했는데 너무 많아. 10%로 낮춰.`); else if (q.deposit > 10) add('warn', `계약금 ${q.deposit}%. 보통 10%쯤에서 시작해. 자재 선금이면 자재 이름을 적어.`);
  if (q.until && today && q.until < today) add('warn', '견적 유효기간이 지났어. 같은 값인지 다시 물어봐.');
  if (!q.checks?.paper) add('info', '말로 들은 값은 견적이 아니야. 수량과 규격이 적힌 종이를 받아.');
  const near = others.map(o => normalize(o, base)).filter(o => o.total && !o.blind).map(o => o.total); if (near.length >= 2 && !n.blind && n.total < Math.min(...near) * .8) add('warn', '다른 곳보다 20% 넘게 싸. 빼먹은 게 없는지 한 번 더 봐.');
  const rank = { fail: 0, warn: 1, info: 2 }; return w.sort((a, b) => rank[a.level] - rank[b.level]);
}
const key = n => n.total ? n.total + (n.blind ? 1e13 : 0) : 1e15;
/** 같은 공종 견적을 맞춘 금액 순으로 */
export const rank = (qs, base) => qs.map(q => ({ q, n: normalize(q, base) })).sort((a, b) => key(a.n) - key(b.n));

/* ---------- 기성금(일이 끝난 만큼 주는 돈) ---------- */
// [이름, %, 언제(공정표 작업 id 후보), 주기 전에 볼 것]
const P = (name, pct, tasks, look) => ({ name, pct, tasks, look });
export const PAYPLAN = {
  all: [P('계약금', 10, ['p_quote'], '서명한 계약서, 항목별 내역서'), P('기초 끝', 20, ['f_strip', 'f_cure'], '철근 사진, 레미콘 납품서, 배관 수압시험'), P('지붕 끝', 25, ['rf_gutter', 'rf_cover', 'rf_mem'], '골조·철물 검측 사진, 방수시트 겹침'), P('외장 끝', 20, ['e_unscaf', 'e_seal'], '단열 사진, 창 둘레 물 뿌리기 시험'), P('마감 끝', 15, ['x_clean'], '하자 목록을 다 고친 뒤'), P('사용승인 뒤 잔금', 10, ['z_apply'], '사용승인서, 하자보수 보증, 설명서와 열쇠')],
  earth: [P('계약금', 10, ['p_quote'], '계약서, 내역서'), P('철근 검측 통과', 40, ['f_check'], '간격, 받침, 배관 구멍 사진'), P('되메우기 끝', 40, ['f_strip', 'f_cure'], '레미콘 납품서, 기초 치수와 수평'), P('잔금', 10, ['fr_sill', 'f_strip'], '골조팀이 치수를 재고 이상 없을 때')],
  frame: [P('계약금', 10, ['p_quote'], '계약서, 내역서'), P('자재 현장 도착', 30, ['fr_sill', 'fr_brick1', 'fr_form1'], '등급 도장, 수량, 함수율'), P('벽·지붕 뼈대 끝', 45, ['rf_sheath', 'fr_check', 'fr_strip'], '철물 누락, 수직·수평'), P('잔금', 15, ['fr_check', 'fr_block', 'fr_strip', 'rf_cover'], '검측 지적을 다 고친 뒤')],
  window: [P('계약금', 30, ['w_order'], '창 목록표와 열관류율. 주문 제작이라 선금이 커'), P('현장 도착', 40, ['w_install'], '크기, 유리 두께, 로이 표시, 긁힘'), P('잔금', 30, ['w_check'], '물 뿌리기 시험, 열고 잠그기')],
  furn: [P('계약금', 30, ['x_kitmake'], '도면, 상판 이름, 하드웨어 이름'), P('설치 전', 40, ['x_kit'], '실측 도면대로 왔는지'), P('잔금', 30, ['x_clean'], '문 간격, 물샘, 서랍')],
  etc: [P('계약금', 10, [], '계약서, 내역서'), P('절반 끝', 40, [], '덮기 전 사진'), P('다 끝', 40, [], '치수와 시험 결과'), P('잔금', 10, [], '하자를 고친 뒤')]
};
const STAGE_OF = { temp: ['site', 'exterior'], roof: ['roof', 'roof'], ext: ['insul', 'exterior'], elec: ['mep', 'finish'], plumb: ['mep', 'finish'], insul: ['insul', 'interior'], wet: ['interior', 'finish'], finish: ['finish', 'finish'], civil: ['civil', 'civil'] };
/** 공종의 기본 지급표에 공정표 날짜를 붙인다 */
export function defaultPay(trade, tasks = []) {
  const by = new Map(tasks.map(t => [t.id, t])), rows = PAYPLAN[trade] || PAYPLAN.etc, [a, b] = STAGE_OF[trade] || [], s = tasks.filter(t => t.stage === a), e = tasks.filter(t => t.stage === b), first = s.length ? Math.min(...s.map(t => +t.start)) : 0, last = e.length ? Math.max(...e.map(t => +t.end)) : 0;
  let prev = 0;
  return rows.map((r, i) => { let due = r.tasks.map(x => by.get(x)).find(Boolean)?.end; if (!due && first && last) due = new Date(first + (last - first) * i / (rows.length - 1)); if (due) prev = Math.max(prev, +due); // 뒤 순서가 앞보다 빠를 수 없다
    return { name: r.name, pct: r.pct, look: r.look, due: due ? new Date(prev) : null }; });
}
/** 지급표가 위험한지 */
export function payWarnings(rows) {
  const out = [], total = sum(rows, r => +r.pct || 0), first = +rows[0]?.pct || 0, last = +rows[rows.length - 1]?.pct || 0;
  if (Math.abs(total - 100) > .01) out.push({ level: 'fail', text: `합계가 ${total}%야. 100%로 맞춰.` });
  if (first > 30) out.push({ level: 'fail', text: `처음에 ${first}%를 주면 업체가 사라졌을 때 잃는 돈이 커. 10%쯤으로 낮추거나 선급금 보증서를 받아.` }); else if (first > 10) out.push({ level: 'warn', text: `계약금 ${first}%. 주문 제작이 아니면 10%쯤으로 낮춰.` });
  if (last < 10) out.push({ level: 'warn', text: `잔금이 ${last}%뿐이야. 하자를 고치게 하는 힘은 잔금에서 나와. 10% 이상 남겨.` });
  return out;
}

/* ---------- 일용직 세금 ---------- */
/** 하루 일당과 일수 → 뗄 세금. (일당-15만원)×6%×45%. 한 번에 줄 때 합계가 1,000원 미만이면 안 뗀다 */
export function dayTax(wage, days, payDaily = false) {
  const one = Math.max(0, wage - 150000) * .06 * .45, raw = payDaily ? (one < 1000 ? 0 : Math.floor(one / 10) * 10 * days) : (one * days < 1000 ? 0 : Math.floor(one * days / 10) * 10);
  const local = Math.floor(raw * .1 / 10) * 10; return { gross: wage * days, income: raw, local, net: wage * days - raw - local, perDay: one };
}
