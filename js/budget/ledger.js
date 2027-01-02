// 쓴 돈(장부): 기록, 예산과 비교
import { h, btn, field, modal, toast, note, fmt, confirmBox, group, row } from '../core/ui.js';
import { fold } from '../work/pages.js';
import { saveFile, csv } from '../core/files.js';
import { uid } from '../core/model.js';
import { budgetRows, bar, spentBy, digits } from './parts.js';
const METHODS = ['계좌이체', '신용카드', '체크카드', '현금', '대출 실행', '기타'], PROOFS = ['세금계산서', '카드전표', '현금영수증', '계산서(면세)', '일용노무비 지급명세서', '간이영수증', '없음'];
const WEAK = ['간이영수증', '없음'];

export function ledgerTab(s) {
  const { cost, b, ui } = s, groups = budgetRows(cost).filter(g => g.kind !== 'reserve'), nameOf = id => groups.find(g => g.id === id)?.name || '예산 밖', spent = spentBy(b.ledger), total = b.ledger.reduce((a, r) => a + r.amount, 0);
  const list = [...b.ledger].sort((x, y) => y.date.localeCompare(x.date)).filter(r => !ui.lf || r.stage === ui.lf), weak = b.ledger.filter(r => WEAK.includes(r.proof)), weakSum = weak.reduce((a, r) => a + r.amount, 0);

  async function edit(rec) {
    const r = rec || { date: fmt.iso(new Date()), item: '', amount: '', stage: ui.last || groups[0].id, method: '계좌이체', proof: '세금계산서', vendor: '', memo: '' };
    const f = { date: field('날짜', { type: 'date', value: r.date, required: true }), item: field('무엇에', { value: r.item, maxLength: 60, placeholder: '레미콘 6대' }), amount: field('얼마(부가세까지)', { value: r.amount === '' ? '' : fmt.n(r.amount), inputMode: 'numeric', suffix: '원' }),
      stage: field('공정', { value: r.stage, options: groups.map(g => [g.id, g.name]) }), method: field('결제수단', { value: r.method, options: METHODS }), proof: field('증빙', { value: r.proof, options: PROOFS, hint: '취득세 신고 때 공사비를 증명하는 종이' }), vendor: field('받은 곳', { value: r.vendor || '', maxLength: 40 }), memo: field('메모', { value: r.memo || '', maxLength: 200 }) };
    const openMore = new Set(r.vendor || r.memo ? ['more'] : []);
    for (;;) {
      const err = h('p.b-err', { role: 'alert' }), body = h('div.v-budget.b-dlg', h('div.b-form', f.item, f.amount, f.date, f.stage, f.proof, f.method), fold(openMore, 'more', '받은 곳과 메모', h('div.b-form', f.vendor, f.memo)), err); if (edit.err) { err.textContent = edit.err; edit.err = ''; }
      const v = await modal({ title: rec ? '쓴 돈 고치기' : '쓴 돈 적기', body, actions: [rec ? { label: '지우기', value: 'del', kind: 'danger' } : { label: '취소', value: null }, { label: '저장', value: 'ok', kind: 'primary' }] }); if (!v) return; if (v === 'del') return remove(rec);
      const amount = digits(f.amount.value()), item = f.item.value().trim(), date = f.date.value();
      if (!date) { edit.err = '날짜를 넣어'; continue; } if (!item) { edit.err = '무엇에 썼는지 적어'; continue; } if (!amount) { edit.err = '금액을 숫자로 넣어'; continue; }
      const next = { ...r, id: r.id || uid('p'), date, item, amount, stage: f.stage.value(), method: f.method.value(), proof: f.proof.value(), vendor: f.vendor.value().trim(), memo: f.memo.value().trim() };
      ui.last = next.stage; s.save(x => { const i = x.ledger.findIndex(q => q.id === next.id); if (i < 0) x.ledger.push(next); else x.ledger[i] = next; }); toast(rec ? '고쳤어' : '적었어'); return;
    }
  }
  const remove = async r => { if (await confirmBox('이 줄을 지울까', `${fmt.date(fmt.parse(r.date))} ${r.item} ${fmt.won(r.amount)}. 되돌릴 수 없어.`, '지우기')) { s.save(x => { x.ledger = x.ledger.filter(q => q.id !== r.id); }); toast('지웠어'); } };
  const paid = s.project.ext.materials?.paid || {}, bring = s.boq.filter(i => paid[i.id] > 0 && !b.ledger.some(r => r.src === i.id));
  const pull = () => { s.save(x => bring.forEach(i => x.ledger.push({ id: uid('p'), src: i.id, date: fmt.iso(new Date()), item: i.name, amount: Math.round(paid[i.id]), stage: i.stage, method: '기타', proof: '없음', vendor: i.where || '', memo: '자재 구매에서 가져옴. 날짜와 증빙을 고쳐' }))); toast(`${bring.length}건 가져왔어. 날짜와 증빙을 고쳐`); };
  const exportCsv = () => saveFile('지출장부.csv', csv([['날짜', '공정', '항목', '금액(원)', '결제수단', '증빙', '받은 곳', '메모'], ...[...b.ledger].sort((x, y) => x.date.localeCompare(y.date)).map(r => [r.date, nameOf(r.stage), r.item, r.amount, r.method, r.proof, r.vendor, r.memo]), ['', '', '합계', total, '', '', '', '']]), 'text/csv');

  const weakOne = r => WEAK.includes(r.proof);
  const line = r => { const el = row({ title: r.item, sub: [`${+r.date.slice(5, 7)}.${+r.date.slice(8)}`, nameOf(r.stage), r.vendor || r.method].filter(Boolean).join(' · '), badge: weakOne(r) && h('span.badge.warn', '증빙 ' + r.proof), value: fmt.won(r.amount), onclick: () => edit(r) }); el.dataset.id = r.id; return el; };
  const rows = groups.map(g => ({ g, plan: g.withVat, used: spent[g.id] || 0 })), used = rows.filter(r => r.used), over = rows.filter(r => r.used > r.plan), outside = Object.keys(spent).filter(k => !groups.some(g => g.id === k)).reduce((a, k) => a + spent[k], 0), pct = total / cost.total * 100;
  const shown = ui.allLedger ? list : list.slice(0, 30);
  return { actions: [b.ledger.length > 0 && btn('장부 저장(CSV)', exportCsv, { icon: 'down' })], body: [
    h('section.b-hero', h('p', '지금까지'), h('strong', fmt.man(total)), h('div.b-meter', bar(total, cost.total, total > cost.total ? 'over' : '')), h('p.b-sub', `예산 ${fmt.man(cost.total)} 중 ${fmt.n(pct, 1)}%`), btn('쓴 돈 적기', () => edit(), { icon: 'plus', kind: 'primary' })),
    bring.length > 0 && group('', [row({ icon: 'cart', title: `자재에서 산 값 ${bring.length}건 가져오기`, sub: '가져온 다음 날짜와 증빙만 고쳐', onclick: pull })]),
    over.length > 0 && note('fail', `예산을 넘긴 공정 ${over.length}개: ${over.map(r => `${r.g.name} ${fmt.man(r.used - r.plan)} 초과`).join(', ')}. 예비비 ${fmt.man(cost.contingency)}에서 빼.`),
    weakSum > 0 && note('warn', `증빙이 약한 지출 ${weak.length}건, ${fmt.man(weakSum)}. 지금 세금계산서나 현금영수증을 달라고 해. 나중엔 안 끊어줘.`),
    b.ledger.length ? h('section.b-list', h('div.b-lh', h('h2', '적은 것'), used.length > 1 && h('select', { id: 'b-lf', 'aria-label': '공정 골라 보기', onchange: e => { ui.lf = e.target.value; s.redraw(); } }, [['', `전체 ${b.ledger.length}건`], ...used.map(r => [r.g.id, r.g.name])].map(([v, l]) => h('option', { value: v, selected: v === (ui.lf || '') }, l)))), h('div.rows', shown.map(line), list.length > shown.length && h('button.r.b-moreline', { type: 'button', onclick: () => { ui.allLedger = true; s.redraw(); } }, `${list.length - shown.length}건 더`)))
      : h('p.b-empty', '측량비든 삽 한 자루든 오늘 쓴 것부터 적어. 증빙이 있어야 취득세 신고 때 공사비로 인정받기 쉬워.'),
    b.ledger.length > 0 && fold(ui.open, 'vs', '예산과 비교', h('ul.b-vs', (ui.allRows ? rows : used).map(r => h('li', h('span', h('b', r.g.name), h('small' + (r.used > r.plan ? '.b-over' : ''), r.used > r.plan ? `${fmt.man(r.used - r.plan)} 초과` : `${fmt.man(r.plan - r.used)} 남음`)), h('span.num', `${fmt.man(r.used)} / ${fmt.man(r.plan)}`), h('span.b-vt', bar(r.used, Math.max(r.plan, r.used), r.used > r.plan ? 'over' : ''))))),
      outside > 0 && h('p.b-cap', `예산에 없는 공정으로 적은 돈 ${fmt.man(outside)}`), btn(ui.allRows ? '쓴 공정만 보기' : '모든 공정 보기', () => { ui.allRows = !ui.allRows; s.redraw(); }))] };
}
