// 견적 비교: 같은 조건으로 요청 → 받은 값 입력 → 실제 낼 돈으로 맞춰 비교
import { uid } from '../core/model.js';
import { h, btn, badge, field, fmt, modal, confirmBox, toast, row, more, menu } from '../core/ui.js';
import { saveFile, csv, copy } from '../core/files.js';
import { moneyField, moneyInput } from '../budget/parts.js';
import { TRADES, tradeOf } from './scope.js';
import { VAT, MODE, ST, CHECKS, newQuote, warnings, rank, itemSum } from './compare.js';
import { fold, hero } from './parts.js';
import { looksPrivate } from '../docs/render.js';

const label = (list, v) => list.find(o => o[0] === v)?.[1] || '', cost = i => i.material + i.labor, today = () => fmt.iso(new Date());

export function quotesTab(s) {
  const tid = s.ui.trade || (s.mode === '도급' ? 'all' : 'frame'), t = tradeOf(tid), base = s.base[tid], mine = s.team.quotes.filter(q => q.trade === tid), list = rank(mine, base), best = list.find(r => r.n.total && !r.n.blind);
  const count = id => s.team.quotes.filter(q => q.trade === id).length, setTrade = v => { s.ui.trade = v; s.redraw(); };
  const pick = h('div.field.t-trade', h('label', { htmlFor: 'q-trade' }, '무슨 공사'), h('select', { id: 'q-trade', onchange: e => setTrade(e.target.value) }, TRADES.map(x => h('option', { value: x.id, selected: x.id === tid }, x.name + (count(x.id) ? ` (${count(x.id)}곳)` : '')))));
  const ask = (kind = '') => btn('견적 요청서', () => requestDoc(s, t, base), { icon: 'sheet', kind }), add = (kind = '') => btn('견적 넣기', () => editQuote(s, tid), { icon: 'plus', kind }), refNote = tid === 'all' ? '우리 물량에 관리비·이윤, 부가세까지 넣은 추정값이야.' : '우리 물량에 부가세까지 넣은 추정값이야. 업체 관리비 10~20%는 더 붙어.';
  if (!mine.length) return [hero({ k: `${t.name} 기준가(추정)`, title: fmt.man(base.total * 1.1), text: `${refNote} 이 요청서를 세 곳에 똑같이 보내야 비교가 돼.`, actions: [ask('primary'), add()] }), pick, scopeTable(s, base)];
  const others = q => mine.filter(o => o !== q), chosen = list.find(r => r.q.picked), top = chosen || best, fair = list.filter(r => r.n.total && !r.n.blind).length > 1;
  return [
    hero({ k: chosen ? `${t.name} · 정한 곳` : top ? `${t.name} · ${fair ? '맞춰 보니 제일 싼 곳' : '맞춘 금액'}` : '아직 비교할 수 없어', title: top ? `${top.q.vendor || '이름 없음'} ${top.n.total ? fmt.man(top.n.total) : ''}` : '들어 있는 일을 표시해', text: mine.length < 3 ? `지금 ${mine.length}곳 받았어. 3곳은 받아야 비싼지 싼지 보여.` : `기준가 ${fmt.man(base.total * 1.1)}. ${refNote}`, actions: [add('primary'), ask(), menu([btn('비교표 CSV', () => exportCsv(t, base, list), { icon: 'down' })])] }), pick,
    h('section', h('h2', '받은 견적'), h('p.t-cap', '부른 돈에 빠진 일과 부가세를 더한, 실제로 나갈 돈이야.'), h('ul.t-rank', list.map(({ q, n }) => bars(s, q, n, base, best, list)))),
    h('section', h('h2', '걸리는 점'), list.map(({ q }) => { const w = warnings(q, base, t, { today: today(), others: others(q) }), n = w.filter(x => x.level !== 'info').length; return fold(s, 'w-' + q.id, `${q.vendor || '이름 없음'} · ${n ? n + '개' : '큰 문제 없어'}`, h('ul.t-warns', w.map(w => h('li', badge(w.level, { fail: '위험', warn: '물어봐', info: '참고' }[w.level]), h('span', w.text))))); }),
      fold(s, 'matrix', '항목별로 견주기', matrix(s, list, base))), scopeTable(s, base)];
}

function bars(s, q, n, base, best, list) {
  const risk = warnings(q, base, tradeOf(q.trade), { today: today(), others: list.map(r => r.q).filter(o => o !== q) }).filter(x => x.level === 'fail').length;
  if (n.blind) n = { ...n, add: 0, missing: 0, material: 0, total: n.paid };
  const max = Math.max(base.total * 1.1, ...list.map(r => (r.n.blind ? r.n.paid : r.n.total) || 0)), w = v => ({ width: Math.max(0, v / max * 100) + '%' });
  return h('li' + (q.picked ? '.on' : ''), h('div.t-rh', h('b', q.vendor || '이름 없음'), best?.q === q && list.filter(r => r.n.total && !r.n.blind).length > 1 && badge('ok', '맞춰 보니 제일 싸'), risk > 0 && badge('fail', `위험 ${risk}개`), q.picked && badge('info', '정한 곳'), h('strong.num', n.blind ? '비교 못 해' : n.total ? fmt.man(n.total) : '금액 없음')),
    n.total && h('div.t-bar', { role: 'img', 'aria-label': `부른 값 ${fmt.man(n.paid)}, 더할 값 ${fmt.man(n.add)}, 기준 ${fmt.man(n.base)}` }, h('span.a', { style: w(n.paid) }), h('span.b', { style: w(n.add) }), h('i', { style: { left: n.base / max * 100 + '%' } })),
    h('div.t-rf', h('small', n.blind ? `부른 값 ${fmt.man(n.paid)}. 무엇이 들어 있는지 골라야 비교돼` : n.total ? `부른 값 ${fmt.man(n.paid)}${q.vat === 'ex' || q.vat === 'ask' ? '(부가세 더함)' : ''}${n.missing ? ` + 빠진 일 ${fmt.man(n.missing)}` : ''}${n.material ? ` + 내가 살 자재 ${fmt.man(n.material)}` : ''}. 기준보다 ${Math.abs(Math.round(n.diff * 100))}% ${n.diff >= 0 ? '비싸' : '싸'}` : '금액을 넣어'),
      h('span.row', btn('고치기', () => editQuote(s, q.trade, q), { kind: 'ghost' }), btn(q.picked ? '정한 것 취소' : '이곳으로 정하기', () => choose(s, q), { kind: q.picked ? 'ghost' : '' }))));
}
function choose(s, q) {
  const on = !q.picked; s.save(t => { t.quotes.forEach(o => { if (o.trade === q.trade) o.picked = on && o.id === q.id; }); });
  toast(on ? `${q.vendor || '이 업체'}로 정했어. 계약·돈 주기에서 지급표를 봐` : '취소했어');
}
const matrix = (s, list, base) => h('div.scroll', { dataset: { keep: 1 } }, h('table.t-mx', h('thead', h('tr', h('th', '항목'), h('th.num', '우리 기준'), list.map(({ q }) => h('th', q.vendor || '이름 없음')))),
  h('tbody', base.items.map(i => h('tr', h('th', { scope: 'row' }, i.name, i.why && h('small', i.why)), h('td.num', cost(i) ? fmt.man(cost(i)) : '-'), list.map(({ q }) => { const v = q.items[i.k] || { st: 'ask' }; return h('td', v.st === 'in' ? h('span', v.amount ? fmt.man(v.amount) : '포함') : h('span.t-' + v.st, label(ST, v.st))); }))),
    h('tr', h('th', { scope: 'row' }, '자재'), h('td'), list.map(({ q }) => h('td', label(MODE, q.mode)))), h('tr', h('th', { scope: 'row' }, '부가세'), h('td'), list.map(({ q }) => h('td', label(VAT, q.vat)))), h('tr', h('th', { scope: 'row' }, '계약금'), h('td'), list.map(({ q }) => h('td', q.deposit != null && q.deposit !== '' ? q.deposit + '%' : '-'))))));
const scopeTable = (s, base) => fold(s, 'scope', `이 공사에 들어가는 일 ${base.items.length}가지`, h('div.t-flat', base.items.map(i => row({ title: i.name, sub: [i.why || i.rows.slice(0, 5).map(r => r.name).join(', ') + (i.rows.length > 5 ? ` 외 ${i.rows.length - 5}개` : ''), cost(i) > 0 && `자재 ${i.material ? fmt.man(i.material) : '-'}, 시공 ${i.labor ? fmt.man(i.labor) : '-'}`].filter(Boolean).join(' · '), value: cost(i) ? fmt.man(cost(i)) : '물어봐' }))), h('p.t-cap', '부가세 별도. 2026년 추정 단가고 자재 화면에서 고친 값이 반영돼.'));

export async function editQuote(s, trade, old) {
  const base = s.base[trade], q = structuredClone(old || newQuote(uid('q'), trade)), prev = s.team.quotes.at(-1); if (!old && prev?.vendor && prev.trade !== trade) q._hint = prev.vendor;
  const f = { vendor: field('업체 이름', { value: q.vendor, maxLength: 40, placeholder: q._hint ? `예: ${q._hint}` : '' }), phone: field('전화', { value: q.phone, type: 'tel', maxLength: 20 }), date: field('받은 날', { type: 'date', value: q.date || today() }), until: field('유효기간', { type: 'date', value: q.until }),
    mode: field('무엇까지 해 줘', { value: q.mode, options: MODE }), vat: field('부가세', { value: q.vat, options: VAT }), amount: moneyField('qe-amount', '부른 총액', q.amount, v => { q.amount = v; tick(); }), deposit: field('계약금', { type: 'number', value: q.deposit ?? '', min: 0, max: 100, suffix: '%' }) };
  const rows = base.items.map(i => { const v = q.items[i.k] ||= { st: 'ask', amount: null }; const inp = moneyInput('qe-i-' + i.k, i.name + ' 금액(만원)', v.amount, n => { v.amount = n; if (n) { v.st = 'in'; sel.value = 'in'; } tick(); }, { unit: 1e4, placeholder: '만원' });
    const sel = h('select', { 'aria-label': i.name + ' 포함 여부', onchange: e => { v.st = e.target.value; tick(); } }, ST.map(([a, l]) => h('option', { value: a, selected: v.st === a }, l)));
    return { sel, v, el: h('li', h('div', h('b', i.name), h('small', i.why || `기준 ${fmt.man(cost(i))}`)), sel, inp) }; });
  const checks = CHECKS.map(([k, l]) => field(l, { type: 'checkbox', value: q.checks[k], onchange: v => { q.checks[k] = v; } })), memo = field('메모', { type: 'textarea', value: q.note, maxLength: 500 }), total = h('p.t-cap'), err = h('p.t-err', { role: 'alert' });
  const tick = () => { const n = itemSum(q); total.textContent = `포함 ${rows.filter(r => r.v.st === 'in').length}개, 빠짐 ${rows.filter(r => r.v.st === 'out').length}개, 안 물어봄 ${rows.filter(r => r.v.st === 'ask').length}개.` + (n ? ` 적은 항목 합 ${fmt.man(n)}.` : ' 항목별 금액은 견적서에 있을 때만 적어.'); }; tick();
  const body = h('div.t-qe', h('div.t-form', f.vendor, f.amount, f.vat, f.mode), h('div.t-rh', h('h4', '들어 있는 일'), btn('모두 포함으로', () => { rows.forEach(r => { r.v.st = 'in'; r.sel.value = 'in'; }); tick(); }, { kind: 'ghost' })), total, more(`하나씩 표시하기 ${rows.length}개`, h('ul.t-items', rows.map(r => r.el))), more('계약금, 전화, 날짜, 메모', h('div.t-form', f.deposit, f.phone, f.date, f.until), memo), more('업체 확인', checks), err);
  for (;;) {
    const act = await modal({ title: `${tradeOf(trade).name} 견적`, wide: true, body, actions: [...(old ? [{ label: '지우기', value: 'del', kind: 'danger' }] : []), { label: '취소', value: null }, { label: '저장', value: 'ok', kind: 'primary' }] });
    if (!act) return;
    if (act === 'del') { if (await confirmBox('견적을 지울까', `${old.vendor || '이름 없는'} 견적이 사라져. 되돌릴 수 없어.`, '지우기')) { s.save(t => { t.quotes = t.quotes.filter(o => o.id !== old.id); }); toast('지웠어'); return; } continue; }
    const dep = f.deposit.input.value;
    Object.assign(q, { vendor: f.vendor.value().trim(), phone: f.phone.value().trim(), date: f.date.value(), until: f.until.value(), mode: f.mode.value(), vat: f.vat.value(), deposit: dep === '' ? null : Math.min(100, Math.max(0, +dep || 0)), note: memo.value().trim() }); delete q._hint;
    err.textContent = !q.vendor ? '업체 이름을 넣어. 별명도 괜찮아.' : [q.vendor, q.phone, q.note].some(looksPrivate) ? '주민등록번호처럼 보이는 숫자가 있어. 빼고 저장해.' : ''; if (err.textContent) continue;
    s.save(t => { const i = t.quotes.findIndex(o => o.id === q.id); if (i < 0) t.quotes.push(q); else t.quotes[i] = q; }); toast('저장했어'); return;
  }
}

/** 업체에 똑같이 보낼 요청서. 단가 칸은 비운다. 개인정보는 안 넣는다 */
export function requestText(s, t, base) {
  const A = s.d.areas, H = s.project.house, lines = i => i.rows.map(r => `   · ${r.name}${r.spec ? `(${r.spec})` : ''} ${fmt.n(r.qty, 2)}${r.unit}`);
  return [`[견적 요청] 단독주택 신축 ${t.name}`, '', `규모: 연면적 ${fmt.n(A.gross, 1)}㎡, ${A.floors}층, ${H.system}, ${H.roof.type}`, `공사 시기: ${s.tasks.length ? '공정표 협의' : '협의'}`, '', '아래 수량은 건축주가 초안 도면으로 계산한 값입니다. 다르게 보시면 수량을 고쳐서 적어 주십시오.', '',
    ...base.items.flatMap((i, n) => [`${n + 1}. ${i.name}${i.why ? ` - ${i.why}` : ''}`, ...(t.id === 'all' ? [] : lines(i)), '   포함 / 제외:            금액(자재):            금액(시공):']), '',
    '함께 적어 주십시오.', '- 부가가치세 포함 여부와 세금계산서 발행 여부', '- 자재 이름, 규격, 제조사', '- 견적에서 빠지는 일', '- 추가공사 단가', '- 공사 기간과 시작 가능한 날', '- 대금을 나누어 받는 시점과 비율', '- 하자 책임 기간과 하자보수보증서 발급 여부', '- 건설업(또는 해당 업종) 등록번호, 사업자등록번호', '- 산재보험 신고를 누가 하는지'].join('\n');
}
async function requestDoc(s, t, base) {
  const text = requestText(s, t, base), act = await modal({ title: '견적 요청서', wide: true, body: h('div', h('p', '세 곳에 똑같이 보내. 주소와 이름은 안 들어가 있어.'), h('pre.t-pre', { tabIndex: 0 }, text)), actions: [{ label: '닫기', value: null }, { label: 'CSV로 저장', value: 'csv' }, { label: '글로 저장', value: 'txt' }, { label: '복사', value: 'copy', kind: 'primary' }] });
  if (act === 'copy') copy(text); else if (act === 'txt') saveFile(`견적요청_${t.name}.txt`, '\ufeff' + text, 'text/plain');
  else if (act === 'csv') saveFile(`견적요청_${t.name}.csv`, csv([['묶음', '품목', '규격', '단위', '수량', '포함/제외', '자재 단가', '시공 단가', '금액', '비고'], ...base.items.flatMap(i => i.rows.length ? i.rows.map(r => [i.name, r.name, r.spec, r.unit, r.qty, '', '', '', '', '']) : [[i.name, '', '', '식', 1, '', '', '', '', i.why]])]), 'text/csv');
}
function exportCsv(t, base, list) {
  const rows = [['항목', '우리 기준(원, 부가세 별도)', ...list.map(r => r.q.vendor)], ...base.items.map(i => [i.name, Math.round(cost(i)) || '', ...list.map(({ q }) => { const v = q.items[i.k]; return v?.st === 'in' ? v.amount || '포함' : label(ST, v?.st || 'ask'); })])];
  const line = (name, ref, f) => rows.push([name, ref, ...list.map(f)]);
  line('부른 값', '', r => r.q.amount ?? itemSum(r.q) ?? ''); line('부가세', '', r => label(VAT, r.q.vat)); line('자재', '', r => label(MODE, r.q.mode)); line('더한 값(빠진 일·자재)', '', r => Math.round(r.n.add)); line('맞춘 금액(부가세 포함)', Math.round(base.total * 1.1), r => r.n.blind ? '비교 못 함' : r.n.total ? Math.round(r.n.total) : '');
  saveFile(`견적비교_${t.name}.csv`, csv(rows), 'text/csv');
}
