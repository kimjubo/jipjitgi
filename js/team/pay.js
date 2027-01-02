// 계약·돈 주기: 계약 전 점검, 기성금(일이 끝난 만큼 주는 돈) 지급표
import { uid } from '../core/model.js';
import { h, btn, note, field, fmt, modal, toast, confirmBox, row, menu } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { moneyField, digits } from '../budget/parts.js';
import { budgetInit } from '../engine/cost.js';
import { PRECHECK } from '../data/team.js';
import { TRADES, tradeOf } from './scope.js';
import { normalize, defaultPay, payWarnings } from './compare.js';
import { changesInit, changeTotals, ofTrade, signed } from './changes.js';
import { payProgress } from './paycheck.js';
import { fold, hero } from './parts.js';

const STAGE = { all: 'frame', temp: 'site', earth: 'foundation', frame: 'frame', roof: 'roof', ext: 'exterior', window: 'window', elec: 'mep', plumb: 'mep', insul: 'insul', wet: 'interior', finish: 'finish', furn: 'finish', civil: 'civil' };

/** 골조 계약에는 지붕 뼈대도 들어 있다. 예산의 골조·지붕 칸에 기준가 비율로 나눈다. 나머지 공종은 한 칸 */
export function splitStage(tid, base, amount) {
  if (tid !== 'frame') return [[STAGE[tid], amount]];
  const rows = base.items.flatMap(i => i.rows), cost = a => a.reduce((t, r) => t + r.amount + r.laborAmount, 0), all = cost(rows), roof = all ? Math.round(amount * cost(rows.filter(r => r.stage === 'roof')) / all) : 0;
  return [['frame', amount - roof], ['roof', roof]].filter(x => x[1] > 0);
}

/** 지금 보고 있는 계약. 지급·보증서 화면이 같이 쓴다. total=계약금액(부가세까지), change=승인된 변경, known=계약금액이 기준가 추정이 아닌지 */
export function contractOf(s, want) {
  const picked = s.team.quotes.filter(q => q.picked), tid = want || s.ui.payTrade || s.ui.trade && picked.some(q => q.trade === s.ui.trade) && s.ui.trade || picked[0]?.trade || (s.mode === '도급' ? 'all' : 'frame');
  const q = picked.find(x => x.trade === tid), saved = s.team.pay[tid], auto = q ? normalize(q, s.base[tid]).paid : s.base[tid].total * 1.1, total = saved?.total ?? auto ?? 0;
  const rows = saved?.rows?.length ? saved.rows : defaultPay(tid, s.tasks).map((r, i) => ({ id: tid + i, name: r.name, pct: r.pct, look: r.look, due: r.due ? fmt.iso(r.due) : '', paidOn: '', paid: null }));
  const extra = saved?.extra || [], change = changeTotals(ofTrade(s.store.ext('changes', changesInit()), tid)), add = (a, r) => a + (r.paid || 0);
  return { picked, tid, q, saved, total, rows, extra, change, paidRows: rows.reduce(add, 0), paidExtra: extra.reduce(add, 0), known: saved?.total != null || total > 0 && !!q };
}
export const tradeSelect = (s, c, id) => h('div.field.t-trade', h('label', { htmlFor: id }, '무슨 계약'), h('select', { id, onchange: e => { s.ui.payTrade = e.target.value; s.redraw(); } }, TRADES.map(t => { const p = c.picked.find(x => x.trade === t.id); return h('option', { value: t.id, selected: t.id === c.tid }, t.name + (p ? `: ${p.vendor}` : '')); })));

/** 준 돈과 한 일 견주기 */
function compareBox(s, c) {
  const r = payProgress({ trade: c.tid, tasks: s.tasks, records: s.project.ext.schedule?.records, total: c.total + c.change.amount, paid: c.paidRows + c.paidExtra }), pct = v => fmt.n(v, 0) + '%', go = h('a', { href: '#schedule' }, '일정에 끝난 일 표시하기'), title = h('h2', '돈 준 만큼 공사됐어?');
  if (r.skip) return h('section', title, h('p.t-cap', r.skip));
  if (r.level === 'none') return h('section', title, h('p.t-cap', '아직 준 돈이 없어. 돈을 주면 공사가 따라왔는지 여기서 견줘 줄게.'));
  const line = (l, v, cls) => h('div.t-cmp', h('span', l), h('span.t-ctrack', { 'aria-hidden': 'true' }, h('i' + cls, { style: { width: Math.min(100, v) + '%' } }), h('b', { style: { left: Math.min(100, r.allowed) + '%' } })), h('strong.num', pct(v))), over = fmt.man(r.overAmount);
  return h('section', title,
    r.level === 'ok' ? note('info', r.recorded ? '한 일만큼만 나갔어.' : '계약금 정도만 나갔어. 공사가 시작되면 공정표에 표시해.')
      : note(r.level, h('p', r.recorded ? `한 일보다 돈이 약 ${over} 더 나갔어. 일이 따라올 때까지 다음 돈을 주지 마.` : `공정표에 시작 표시가 하나도 없는데 돈은 ${pct(r.paidPct)} 나갔어. 정말 시작 전이면 약 ${over} 더 준 거야.`), h('p', go)),
    line('준 돈', r.paidPct, '.m'), line('한 일', r.actual, '.w'),
    h('p.t-cap', `세로 선(${pct(r.allowed)})은 지금 줘도 되는 만큼이야. 기본 지급표에서 여기까지 일했을 때 줄 돈을 더했어.`), h('p.t-cap', '한 일은 공정표의 일한 날수로 어림해. 정확한 건 감리자나 건축사가 현장을 보고 정해. ', r.level === 'ok' && go));
}

export function payTab(s) {
  const c = contractOf(s), { tid, q, saved, total, rows, change } = c;
  const edit = fn => s.save(t => { const p = t.pay[tid] ||= { total: null, rows: [] }; if (!p.rows.length) p.rows = structuredClone(rows); fn(p); });
  const sum = rows.reduce((a, r) => a + (+r.pct || 0), 0), paid = c.paidRows + c.paidExtra, whole = total + change.amount, now = fmt.iso(new Date()), warn = payWarnings(rows);
  if (q?.deposit > 0 && q.deposit > rows[0].pct) warn.push({ level: 'warn', text: `업체는 계약금 ${q.deposit}%를 말했어. 이 표를 보여 주고 ${rows[0].pct}%로 맞춰.` });

  /** r={name, look}. put(p, 기록)이 어디에 적을지 정한다 */
  const give = async (r, amt, put) => {
    const f = { date: field('준 날', { type: 'date', value: now }), money: moneyField('py-amt', '준 돈(부가세까지)', amt, () => {}, { suffix: '원', unit: 1 }), look: field(`확인했어: ${r.look}`, { type: 'checkbox', value: false }), book: field('예산 화면 지출 장부에도 적기', { type: 'checkbox', value: true }) }, err = h('p.t-err', { role: 'alert' });
    for (;;) { const ok = await modal({ title: `${r.name} 지급`, body: h('div.t-stack', h('p', '계약서와 같은 이름의 통장으로 보내고, 계산서를 먼저 받아.'), f.date, f.money, f.look, f.book, err), actions: [{ label: '취소', value: null }, { label: '줬어', value: 'ok', kind: 'primary' }] }); if (!ok) return;
      const v = digits(f.money.querySelector('input').value), date = f.date.value(); err.textContent = !date ? '날짜를 넣어.' : !v ? '금액을 넣어.' : !f.look.value() ? '확인할 것을 보고 표시해. 안 봤으면 돈을 주지 마.' : ''; if (err.textContent) continue;
      const ref = uid('p'); edit(p => put(p, { paid: v, paidOn: date, ref: f.book.value() ? ref : null }));
      if (f.book.value()) s.store.setExt('budget', b => { splitStage(tid, s.base[tid], v).forEach(([stage, amount], i, all) => b.ledger.push({ id: i ? `${ref}-${stage}` : ref, date, item: `${tradeOf(tid).name} ${r.name}${all.length > 1 ? (stage === 'roof' ? ' (지붕 몫)' : ' (골조 몫)') : ''}`, amount, stage, method: '계좌이체', proof: q && ['ex', 'in', 'none'].includes(q.vat) ? '세금계산서' : '없음', vendor: q?.vendor || '', memo: all.length > 1 ? `지급표에서 적음. 한 번에 준 ${fmt.won(v)}을 골조와 지붕으로 나눔` : '지급표에서 적음' })); }, budgetInit());
      toast('적었어'); return; }
  };
  const payRow = r => give(r, Math.round(total * r.pct / 100), (p, v) => Object.assign(p.rows.find(x => x.id === r.id), v));
  const left = change.amount - c.paidExtra, payExtra = () => give({ name: '승인된 변경분', look: '합의서대로 됐는지, 사진' }, left, (p, v) => { (p.extra ||= []).push({ id: uid('x'), ...v }); });
  const undo = async (r, clear = p => Object.assign(p.rows.find(x => x.id === r.id), { paid: null, paidOn: '', ref: null })) => { if (!await confirmBox('지급 기록을 지울까', '돈을 준 기록과 지출 장부에 같이 적은 줄이 사라져.', '지우기')) return; if (r.ref) s.store.setExt('budget', b => { b.ledger = b.ledger.filter(x => x.id !== r.ref && x.id !== r.ref + '-roof'); }, budgetInit()); edit(clear); };

  /** 줄 하나 고치기. 지급한 줄은 취소도 여기서 */
  const editRow = async r => {
    const f = { name: field('무엇이 끝나면', { id: 'pn-' + r.id, value: r.name, maxLength: 40 }), pct: field('몫', { id: 'pp-' + r.id, type: 'number', value: r.pct, min: 0, max: 100, suffix: '%' }), due: field('예정일', { id: 'pd-' + r.id, type: 'date', value: r.due }) };
    const a = await modal({ title: r.name, body: h('div.t-stack', h('p', h('b', '주기 전에 볼 것. '), r.look + '.'), r.paid && note('info', `${fmt.date(fmt.parse(r.paidOn))}에 ${fmt.man(r.paid)} 줬어.`), f.name, h('div.t-form', f.pct, f.due)), actions: [r.paid ? { label: '지급 취소', value: 'undo', kind: 'danger' } : rows.length > 2 && { label: '지우기', value: 'del', kind: 'danger' }, !r.paid && { label: '돈 줬어', value: 'give' }, { label: '저장', value: 'ok', kind: 'primary' }].filter(Boolean) }); if (!a) return;
    if (a === 'del') return edit(p => { p.rows = p.rows.filter(x => x.id !== r.id); }); if (a === 'undo') return undo(r);
    const n = { name: f.name.value().trim() || r.name, pct: Math.min(100, Math.max(0, f.pct.value() || 0)), due: f.due.value() };
    if (n.name !== r.name || n.pct !== r.pct || n.due !== r.due) edit(p => Object.assign(p.rows.find(x => x.id === r.id), n)); if (a === 'give') return payRow({ ...r, ...n });
  };
  const line = r => row({ title: r.name, sub: r.paid ? `${fmt.date(fmt.parse(r.paidOn))}에 줬어` : [`${fmt.n(r.pct, 1)}%`, r.due && `${fmt.date(fmt.parse(r.due))} 예정`].filter(Boolean).join(' · '), value: fmt.man(r.paid || total * r.pct / 100), icon: r.paid ? 'check' : null, onclick: () => editRow(r) });
  const checked = PRECHECK.filter(([k]) => s.team.pre[tid]?.[k]).length, next = rows.find(r => !r.paid), prog = payProgress({ trade: tid, tasks: s.tasks, records: s.project.ext.schedule?.records, total: whole, paid }), ahead = ['warn', 'fail'].includes(prog.level);
  const addRow = () => edit(p => { p.rows.splice(Math.max(0, p.rows.length - 1), 0, { id: uid('r'), name: '중간 지급', pct: 0, look: '덮기 전 사진, 수량', due: '', paidOn: '', paid: null }); });
  const file = () => saveFile(`지급표_${tradeOf(tid).name}.csv`, csv([['시점', '비율(%)', '금액(원)', '예정일', '확인할 것', '준 날', '준 돈(원)'], ...rows.map(r => [r.name, r.pct, Math.round(total * r.pct / 100), r.due, r.look, r.paidOn, r.paid ?? '']), ...c.extra.map(r => ['승인된 변경분', '', '', '', '', r.paidOn, r.paid])]), 'text/csv');
  const comp = compareBox(s, c);
  return [
    next ? hero({ k: `${tradeOf(tid).name} · 다음에 줄 돈`, title: `${next.name} ${fmt.man(total * next.pct / 100)}`, text: '날짜가 아니라 일이 끝나야 줘.', facts: [['주기 전에 볼 것', next.look], ['예정일', next.due && fmt.date(fmt.parse(next.due))]], actions: [btn('돈 줬어', () => payRow(next), { kind: ahead ? '' : 'primary' })] }) : hero({ title: '돈을 다 줬어', text: `모두 ${fmt.man(paid)} 나갔어.` }),
    h('div.t-form.t-top', tradeSelect(s, c, 'py-trade'), moneyField('py-total', '계약금액(부가세까지)', total, v => edit(p => { p.total = v; }), { hint: saved?.total != null ? '직접 넣은 값' : q ? `${q.vendor} 견적에서 가져옴` : '아직 정한 업체가 없어서 기준가로 채움' })),
    ahead && comp,
    checked < PRECHECK.length && !paid && note('warn', `계약 전 점검이 ${PRECHECK.length - checked}개 남았어. 하나라도 비면 도장 찍지 마.`),
    h('section', h('div.t-sh', h('h2', '돈 주는 순서'), menu([btn('줄 더하기', addRow, { icon: 'plus' }), saved && !paid && btn('처음 표로', () => s.save(t => { delete t.pay[tid]; }), { icon: 'undo' }), btn('지급표 CSV', file, { icon: 'down' })], { title: '지급표 더 보기' })), warn.map(w => note(w.level === 'fail' ? 'fail' : 'warn', w.text)),
      h('div.rows', rows.map(line)), h('p.t-sum', `합계 ${fmt.n(sum, 1)}% · ${fmt.man(total * sum / 100)}${change.amount ? ` · 변경까지 ${fmt.man(whole)}` : ''} · 준 돈 ${fmt.man(paid)} · 남은 돈 ${fmt.man(Math.max(0, whole - paid))}`)),
    (change.count > 0 || c.extra.length > 0) && h('section', h('h2', '승인된 변경'), h('div.rows', row({ title: change.amount ? signed(change.amount, fmt.man) : '0원', sub: `${change.count}건. ${change.amount < 0 ? '줄어든 만큼 잔금에서 빼고 줘.' : '위 표와 따로 줘.'}`, control: left > 0 && btn('변경분 줬어', payExtra) }),
      c.extra.map(r => row({ title: fmt.man(r.paid), sub: `${fmt.date(fmt.parse(r.paidOn))}에 줬어`, icon: 'check', control: btn('취소', () => undo(r, p => { p.extra = p.extra.filter(x => x.id !== r.id); }), { kind: 'ghost', title: '변경분 지급 취소' }) })))),
    !ahead && comp,
    h('section', h('h2', '계약과 안전장치'),
      fold(s, 'pre', `계약 전 점검 ${checked}/${PRECHECK.length}`, h('div.t-flat', PRECHECK.map(([k, l, why]) => h('label.r', { htmlFor: 'pc-' + k }, h('input', { type: 'checkbox', id: 'pc-' + k, checked: !!s.team.pre[tid]?.[k], onchange: e => { const v = e.target.checked; s.save(t => { (t.pre[tid] ||= {})[k] = v; }); } }), h('span.r-t', h('b', l), h('small', why)))))),
      fold(s, 'four', '돈 주기 전 네 가지', h('ul.t-list', h('li', h('b', '일이 끝났어? '), '사진과 시험 결과를 보고 줘.'), h('li', h('b', '계산서가 왔어? '), '상호가 계약서와 같아야 해.'), h('li', h('b', '인부가 돈을 받았어? '), '팀장이 안 주면 인부가 현장에 서. 받았다는 확인을 모아.'), h('li', h('b', '통장 이름이 같아? '), '사장 가족 통장도 안 돼.'))),
      h('div.rows', row({ title: '바뀐 공사', sub: '더하거나 뺀 일과 돈을 적어', icon: 'edit', onclick: () => s.tab('changes') }), row({ title: '돈 지키기', sub: '보증서, 업체가 망했을 때', icon: 'check', onclick: () => s.tab('bond') }), row({ title: '계약서 만들기', sub: '서류 화면에서', icon: 'sheet', onclick: () => s.go('docs') })))
  ];
}
