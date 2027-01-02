// 예산: 총액 한 숫자 → 어디에 드나 → 계산 조건. 쓴 돈·달마다·줄이기·대출은 안쪽 화면
import { settled } from '../core/settle.js';
import { h, btn, note, pageHead, fmt, modal } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { computeBOQ, applyPrices } from '../engine/boq.js';
import { computeCost, budgetInit, SOURCES, COST_AS_OF } from '../engine/cost.js';
import { summaryTab } from '../budget/summary.js';
import { flowTab } from '../budget/flow.js';
import { ledgerTab } from '../budget/ledger.js';
import { saveTab } from '../budget/save.js';
import { loanTab } from '../budget/loan.js';
import { cashFlow } from '../budget/cash.js';
import { addToFlow, lastWorkMonth } from '../budget/draw.js';
import { pages, innerHead } from '../work/pages.js';

const PAGES = { home: [null, summaryTab], ledger: ['쓴 돈', ledgerTab], flow: ['달마다 필요한 돈', flowTab], save: ['돈 줄이기', saveTab], loan: ['대출', loanTab] };

export async function mount(root, ctx) {
  const { store } = ctx; let alive = true, sched = null, changes = null, nav = null;
  const ui = { open: new Set() }; // 펼친 줄처럼 저장 안 하는 상태
  try { sched = await import('../engine/schedule.js'); } catch (e) { console.warn('공정표 없음', e); }
  try { changes = await import('../team/changes.js'); } catch (e) { console.warn('설계변경 장부 없음', e); }

  const state = () => {
    const project = store.project, d = store.derived, boq = applyPrices(computeBOQ(project, d), project.ext.materials?.prices), b = store.ext('budget', budgetInit()), cost = computeCost(project, d, boq);
    let tasks = []; try { tasks = sched?.computeSchedule(project, d) || []; } catch (e) { console.warn('공정 계산 실패', e); }
    let change = { amount: 0, days: 0, count: 0 }; try { change = changes?.changeTotals(store.ext('changes', { list: [] })) || change; } catch (e) { console.warn('설계변경 합계 실패', e); }
    const flow = addToFlow(cashFlow(cost, boq, tasks, sched?.orderPlan), lastWorkMonth(tasks), '승인된 설계변경', change.amount); // 달마다·대출 화면이 같이 쓴다
    return { ...ctx, store, project, d, boq, b, cost, tasks, flow, change, ui, save, redraw, now: state, to: id => nav.to(id), leave: ctx.go };
  };
  const save = fn => store.setExt('budget', fn, budgetInit());
  function draw() {
    if (!alive) return; const keep = document.activeElement?.id, s = state(), [title, page] = PAGES[nav.cur];
    if (!s.boq.length) return root.replaceChildren(pageHead('예산'), h('p.b-empty', '방이 없어서 계산할 게 없어.'), btn('평면부터 그리기', () => ctx.go('plan'), { kind: 'primary' }));
    const made = page(s), { lead, actions = [], body } = Array.isArray(made) ? { body: made } : made;
    root.replaceChildren(nav.cur === 'home' ? pageHead('예산', null, btn('표로 저장(CSV)', exportCsv, { icon: 'down' }), btn('계산 근거', showSources, { icon: 'info' })) : innerHead(nav, '예산', title, lead, ...actions), ...body.flat(3).filter(Boolean));
    if (keep) document.getElementById(keep)?.focus({ preventScroll: true });
  }
  /** 입력칸을 떠나는 순간의 포커스 이동이 끝난 뒤에 다시 그린다 */
  const redraw = settled(draw);

  function exportCsv() {
    const { cost } = state(), kind = { direct: '공사비', indirect: '간접비', tax: '세금', reserve: '예비비' };
    const rows = [['구분', '묶음', '항목', '금액(원, 부가세 별도)', '근거', '직접 고침'], ...cost.groups.flatMap(g => g.items.map(i => [kind[g.kind], g.name, i.name, Math.round(i.amount), i.basis, i.edited ? '예' : ''])), ['', '', '합계(부가세 포함, 땅값 빼고)', cost.total, `${cost.options.mode} 기준, ${COST_AS_OF} 추정`, '']];
    saveFile('예산.csv', csv(rows), 'text/csv');
  }
  function showSources() {
    modal({ title: '계산 근거', wide: true, body: h('div.v-budget.b-dlg', h('p', `확인일 ${fmt.date(COST_AS_OF)}. "법 찾아보기"에 실린 조문은 현행 전문과 대조했고, 나머지는 검색으로 본 내용이야. 세금 신고 전에 시·군 세무과에 한 번 더 물어봐.`),
      h('ul.b-src', SOURCES.map(s => h('li', h('p', !s.ok && h('span.badge.warn', '확인 필요'), !s.ok && ' ', s.text), h('small', s.law, s.url && [' · ', h('a', { href: s.url, target: '_blank', rel: 'noopener' }, '출처')]))))) });
  }
  nav = pages(Object.keys(PAGES), draw); const off = store.subscribe(redraw); draw();
  return () => { alive = false; nav.stop(); redraw.stop(); off(); };
}
