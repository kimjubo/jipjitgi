// 공사비 내역서(엑셀): 요약 / 공종별 내역 / 자재 주문표. DOM 없음.
// 합계는 전부 수식이라 노란 칸(단가, 넣기)을 고치면 따라 바뀐다. 계산식은 engine/cost.js 와 같고, 식이 화면 값과 1원이라도 다르면 그 줄은 식 대신 화면 값을 숫자로 넣는다.
import { PYEONG } from '../core/model.js';
import { computeBOQ, applyPrices, PRICE_AS_OF } from '../engine/boq.js';
import { computeCost, COST_AS_OF } from '../engine/cost.js';
import { computeSchedule, orderPlan } from '../engine/schedule.js';
import { STAGES } from '../data/stages.js';
import { changeTotals } from '../team/changes.js';
import { writeXLSX } from './xlsx.js';

const LIST = '공종별 내역', ORDER = '자재 주문표', SUM = '요약', ref = (sheet, a) => `'${sheet}'!${a}`, sum = (a, f) => a.reduce((s, v) => s + f(v), 0), R = Math.round;
const STATUS = { need: '필요', quote: '견적', order: '주문', in: '입고' };
/** 수량은 화면에서 소수 둘째 자리로 줄인 값이다. 시공비 = 수량×단가 가 화면과 똑같이 나오게 줄이기 전 수량을 되살린다 */
function fullQty(i) { if (!(i.labor > 0)) return i.qty; for (const v of [i.qty, +(i.laborAmount / i.labor).toFixed(4), i.laborAmount / i.labor]) if (R(v * i.labor) === i.laborAmount) return v; return i.qty; }

/** bookSheets(project, d) → {sheets, totals:{material:자재 화면 합계, total:예산 화면 총액, changed:설계변경까지}} */
export function bookSheets(project, d) {
  const ext = project.ext || {}, M = ext.materials || {}, boq = applyPrices(computeBOQ(project, d), M.prices), cost = computeCost(project, d, boq), o = cost.options, later = new Set(o.later || []);
  if (!boq.length) throw new Error('방이 없어서 셀 물량이 없어');
  const stageName = id => STAGES.find(s => s.id === id)?.name || id, H4 = 4, first = H4 + 1, last = H4 + boq.length;

  /* ---------- 공종별 내역 ---------- */
  const rowOf = new Map(boq.map((i, n) => [i.id, first + n]));
  const listRows = [[{ v: '공종별 내역', s: 'title' }], [{ v: `단가는 ${PRICE_AS_OF} 기준 추정 대표값, 부가세 별도. 노란 칸을 견적 값으로 고치면 합계가 다 바뀐다.`, s: 'note' }], [{ v: "'넣기'를 '나중에'로 바꾸면 요약의 총액에서 빠진다. 시공비는 도급 시공비 추정이고 하루 품삯이 아니다.", s: 'note' }],
    ['공종', '분류', '품목', '규격', '수량', '단위', '주문량', '주문 단위', '자재 단가', '재료비', '시공 단가', '시공비', '금액', '넣기', '수량 계산'].map(v => ({ v, s: 'head' })),
    ...boq.map((i, n) => { const r = first + n; return [{ v: stageName(i.stage), s: 'text' }, { v: i.group, s: 'text' }, { v: i.name, s: 'text' }, { v: i.spec, s: 'text' }, { v: fullQty(i), s: 'qty' }, { v: i.unit, s: 'center' }, { v: i.orderQty, s: 'won' }, { v: i.orderUnit, s: 'center' },
      { v: i.price, s: 'edit' }, { v: i.amount, f: `ROUND(G${r}*I${r},0)`, s: 'won' }, { v: i.labor || 0, s: 'edit' }, { v: i.laborAmount, f: `ROUND(E${r}*K${r},0)`, s: 'won' }, { v: i.amount + i.laborAmount, f: `J${r}+L${r}`, s: 'won' }, { v: later.has(i.id) ? '나중에' : '넣기', s: 'editText' }, { v: i.formula, s: 'text' }]; }),
    ['합계(나중에 할 것 포함)', '', '', '', '', '', '', '', ''].map(v => ({ v, s: 'sum' }))];
  const end = last + 1, tot = listRows[end - 1]; [['J', i => i.amount], ['K', null], ['L', i => i.laborAmount], ['M', i => i.amount + i.laborAmount], ['N', null], ['O', null]].forEach(([c, f]) => tot.push(f ? { v: sum(boq, f), f: `SUM(${c}${first}:${c}${last})`, s: 'sumWon' } : { v: '', s: 'sum' }));

  /* ---------- 자재 주문표 ---------- */
  const due = new Map(); let dated = false; // 시작일을 정했을 때만 날짜를 적는다. 오늘 시작한다고 친 날짜를 주문일로 믿으면 안 된다
  if (project.meta?.startDate) try { orderPlan(computeSchedule(project, d), boq).forEach(g => g.items.forEach(i => due.set(i.id, g))); dated = due.size > 0; } catch (e) { console.warn('주문일 계산 실패', e); }
  const orders = boq.map((i, n) => ({ i, n })).sort((a, b) => (due.get(a.i.id)?.order ?? 9e15) - (due.get(b.i.id)?.order ?? 9e15) || a.n - b.n).map(x => x.i), paid = M.paid || {}, lastO = H4 + orders.length;
  const orderRows = [[{ v: '자재 주문표', s: 'title' }], [{ v: `단가는 '${LIST}' 시트에서 가져온다. 거기서 고쳐. 부가세와 운반비는 뺀 값.`, s: 'note' }], [{ v: dated ? '주문일 = 공정표의 쓰는 날 - 납기 - 여유 3일. 빠른 순서로 놓았다.' : '공정표에서 시작일을 정하고 다시 저장하면 주문일이 들어간다.', s: 'note' }],
    ['주문일', '쓰는 날', '구매처', '품목', '규격', '주문량', '단위', '단가', '금액', '납기(일)', '상태', '산 값', '공종'].map(v => ({ v, s: 'head' })),
    ...orders.map((i, n) => { const r = first + n, src = rowOf.get(i.id), g = due.get(i.id); return [{ v: g?.order ?? '', s: 'date' }, { v: g?.need ?? '', s: 'date' }, { v: i.where, s: 'text' }, { v: i.name, s: 'text' }, { v: i.spec, s: 'text' }, { v: i.orderQty, f: ref(LIST, 'G' + src), s: 'won' }, { v: i.orderUnit, s: 'center' }, { v: i.price, f: ref(LIST, 'I' + src), s: 'won' }, { v: i.amount, f: `ROUND(F${r}*H${r},0)`, s: 'won' },
      { v: i.lead, s: 'won' }, { v: STATUS[M.status?.[i.id]] || '필요', s: 'editText' }, { v: Number.isFinite(paid[i.id]) ? paid[i.id] : '', s: 'edit' }, { v: stageName(i.stage), s: 'text' }]; }),
    [...['합계', '', '', '', '', '', '', ''].map(v => ({ v, s: 'sum' })), { v: sum(boq, i => i.amount), f: `SUM(I${first}:I${lastO})`, s: 'sumWon' }, { v: '', s: 'sum' }, { v: '', s: 'sum' }, { v: sum(orders, i => Number.isFinite(paid[i.id]) ? paid[i.id] : 0), f: `SUM(L${first}:L${lastO})`, s: 'sumWon' }, { v: '', s: 'sum' }]];

  /* ---------- 요약 ---------- */
  const rows = [], put = (...r) => rows.push(r), at = () => rows.length + 1, head = (...v) => put(...v.map(x => ({ v: x, s: 'head' }))), pyeong = d.areas.gross / PYEONG;
  put({ v: `${project.meta?.name || '우리 집'} 공사비 요약`, s: 'title' });
  put({ v: `${project.house.system}, 연면적 ${d.areas.gross.toFixed(2)}㎡(${pyeong.toFixed(1)}평), ${o.mode} 기준. 땅값은 빠져 있다.`, s: 'note' });
  put({ v: `${COST_AS_OF} 추정 대표값. 견적서가 아니다. 계약 전에 업체 견적으로 바꿀 것.`, s: 'note' }); put();
  head('공종', '재료비', '시공비', '금액', '설명'); const s0 = at(), col = c => ref(LIST, `$${c}$${first}:$${c}$${last}`), used = STAGES.filter(s => boq.some(i => i.stage === s.id));
  for (const s of used) { const r = at(), g = cost.groups.find(g => g.id === s.id && g.kind === 'direct') || { material: 0, labor: 0, amount: 0 }, f = c => `SUMIFS(${col(c)},${col('A')},A${r},${col('N')},"넣기")`; put({ v: s.name, s: 'text' }, { v: g.material, f: f('J'), s: 'won' }, { v: g.labor, f: f('L'), s: 'won' }, { v: g.amount, f: `B${r}+C${r}`, s: 'won' }, { v: s.desc, s: 'text' }); }
  const D = at(), s1 = D - 1, down = c => `SUM(${c}${s0}:${c}${s1})`; put({ v: '공사비 합계', s: 'sum' }, { v: cost.material, f: down('B'), s: 'sumWon' }, { v: cost.labor, f: down('C'), s: 'sumWon' }, { v: cost.direct, f: down('D'), s: 'sumWon' }, { v: '', s: 'sum' }); put();

  /** 화면 값과 식의 값이 같을 때만 식을 쓴다. 사람이 직접 고친 금액은 늘 숫자 */
  const money = (i, f, v) => f && !i.edited && R(v) === i.amount ? { v: i.amount, f, s: 'won' } : { v: i.amount, s: 'won' }, dir = cost.direct;
  head('공사 밖에 드는 돈', '묶음', '부가세', '금액', '근거'); const i0 = at();
  const ins = R(dir * .27), Dx = `$D$${D}`, soft = { sanjae: [`ROUND(ROUND(${Dx}*0.27,0)*0.0356,0)`, ins * .0356], goyong: [`ROUND(ROUND(${Dx}*0.27,0)*0.0205,0)`, ins * .0205], car: [`ROUND(MAX(400000,${Dx}*0.003),0)`, Math.max(4e5, dir * .003)], ohp: [`ROUND(${Dx}*${+o.ohp || 0}/100,0)`, dir * (+o.ohp || 0) / 100] };
  for (const g of cost.groups.filter(g => g.kind === 'indirect')) for (const i of g.items) put({ v: i.name, s: 'text' }, { v: g.name, s: 'text' }, { v: i.vat ? '10%' : '없음', s: 'center' }, money(i, ...(soft[i.id] || [])), { v: i.basis, s: 'text' });
  const ID = at(), i1 = ID - 1, some = i1 >= i0; put({ v: '공사 밖에 드는 돈 합계', s: 'sum' }, { v: '', s: 'sum' }, { v: '', s: 'sum' }, { v: cost.indirect, f: some ? `SUM(D${i0}:D${i1})` : '0', s: 'sumWon' }, { v: '', s: 'sum' }); put();

  head('세금', '', '', '금액', '근거'); const t0 = at(), base = `($D$${D}+$D$${ID})`, B = dir + cost.indirect, relief = o.rural && d.areas.gross <= 150, taxes = cost.groups.filter(g => g.kind === 'tax').flatMap(g => g.items);
  const softVat = sum(cost.groups.filter(g => g.kind === 'indirect').flatMap(g => g.items), i => i.vat ? i.amount * .1 : 0), rate = +cost.laborVat.toFixed(6), m1 = `$B$${D}*0.1`, l1 = `$C$${D}*${rate}`, vs = some ? `SUMIF($C$${i0}:$C$${i1},"10%",$D$${i0}:$D$${i1})*0.1` : '0', rowT = id => t0 + taxes.findIndex(i => i.id === id);
  const tax = { 'vat-mat': [`ROUND(${m1},0)`, cost.material * .1], 'vat-labor': [`ROUND(${l1},0)`, cost.labor * rate], 'vat-soft': [`ROUND(${m1}+${l1}+${vs},0)-D${rowT('vat-mat')}-D${rowT('vat-labor')}`, R(cost.material * .1 + cost.labor * rate + softVat) - R(cost.material * .1) - R(cost.labor * rate)],
    acq: relief ? [`ROUND(${base}*0.028-MIN(2800000,${base}*0.028),0)`, B * .028 - Math.min(28e5, B * .028)] : [`ROUND(${base}*0.028,0)`, B * .028], edu: [`ROUND(${base}*0.0016,0)`, B * .0016], rural: o.small ? [] : [`ROUND(${base}*0.002,0)`, B * .002] };
  for (const i of taxes) put({ v: i.name, s: 'text' }, { v: '', s: 'text' }, { v: '', s: 'text' }, money(i, ...(tax[i.id] || [])), { v: i.basis, s: 'text' });
  const TD = at(), t1 = TD - 1; put({ v: '세금 합계', s: 'sum' }, { v: '', s: 'sum' }, { v: '', s: 'sum' }, { v: cost.taxes, f: t1 >= t0 ? `SUM(D${t0}:D${t1})` : '0', s: 'sumWon' }, { v: '', s: 'sum' }); put();

  head('총액', '', '', '금액', '설명'); const before = `D${D}+D${ID}+D${TD}`, line = (name, c, why, s = 'text') => put({ v: name, s }, { v: '', s }, { v: '', s }, { ...c, s: s === 'sum' ? 'sumWon' : 'won' }, { v: why, s });
  const C = at(); line('예비비', { v: cost.contingency, f: `ROUND((${before})*${+o.contingency}/100,0)` }, `앞의 세 합계의 ${o.contingency}%`);
  const T = at(); line('합계', { v: cost.total, f: `${before}+D${C}` }, '부가세 포함. 예산 화면의 총액과 같은 값', 'sum');
  if (pyeong > 0) line('평당', { v: cost.perPyeong, f: `D${T}/(${d.areas.gross}/${PYEONG})` }, `연면적 ${pyeong.toFixed(1)}평으로 나눈 값`);
  if (cost.units?.homes) line('집마다', { v: R(cost.units.perHome) }, `집 ${cost.units.homes}채 평균. 총액을 집·가게 바닥면적대로 나눈 값`);
  if (cost.units?.shops) line('가게 1㎡에', { v: R(cost.units.perM2) }, `가게 ${cost.units.shops}칸, 바닥 ${cost.units.shopArea.toFixed(1)}㎡`);
  const chg = changeTotals(ext.changes); if (chg.count) { const r = at(); line('승인된 설계변경', { v: chg.amount }, `${chg.count}건. 업체·견적의 설계변경 장부`); line('바뀐 총액', { v: cost.total + chg.amount, f: `D${T}+D${r}` }, '합계 + 승인된 설계변경', 'sum'); }
  const material = sum(boq, i => i.amount); line('참고: 자재비만', { v: material, f: ref(ORDER, `I${lastO + 1}`) }, `자재 구매 화면의 예상 자재비. 부가세 별도${later.size ? ", '나중에' 할 것도 들어 있다" : ''}`);

  return { totals: { material, total: cost.total, changed: cost.total + (chg.count ? chg.amount : 0) }, sheets: [
    { name: SUM, cols: [30, 17, 15, 18, 64], rows, portrait: true },
    { name: LIST, cols: [14, 14, 26, 30, 10, 7, 10, 15, 12, 14, 12, 14, 15, 9, 60], rows: listRows, freeze: H4, filter: `A${H4}:O${last}`, lists: [{ ref: `N${first}:N${last}`, items: ['넣기', '나중에'] }] },
    { name: ORDER, cols: [12, 12, 15, 26, 30, 10, 15, 12, 14, 9, 9, 14, 14], rows: orderRows, freeze: H4, filter: `A${H4}:M${lastO}`, lists: [{ ref: `K${first}:K${lastO}`, items: Object.values(STATUS) }] }] };
}
/** 파일로 → {blob, totals} */
export async function buildBook(project, d) { const b = bookSheets(project, d); return { blob: await writeXLSX(b.sheets, { title: `${project.meta?.name || '우리 집'} 공사비 내역` }), totals: b.totals }; }
