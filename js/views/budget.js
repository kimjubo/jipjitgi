// 예산: 총액, 월별로 필요한 돈, 지출 장부, 줄이기, 대출
import { settled } from '../core/settle.js';
import { h, btn, note, segmented, pageHead, fmt, modal } from '../core/ui.js';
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

const TABS = [['sum', '총액', summaryTab], ['flow', '월별 돈', flowTab], ['ledger', '지출 장부', ledgerTab], ['save', '줄이기', saveTab], ['loan', '대출', loanTab]];

export async function mount(root, ctx) {
  const { store } = ctx; let tab = 'sum', alive = true, sched = null, changes = null;
  const ui = {}; // 탭 안에서 펼친 줄처럼 저장 안 하는 상태
  const head = h('div.b-tabs'), body = h('div.b-body');
  root.append(pageHead('예산', null, btn('CSV 저장', exportCsv, { icon: 'down' }), btn('계산 근거', showSources, { icon: 'info' })), head, body);
  try { sched = await import('../engine/schedule.js'); } catch (e) { console.warn('공정표 없음', e); }

  try { changes = await import('../team/changes.js'); } catch (e) { console.warn('설계변경 장부 없음', e); }

  const state = () => {
    const project = store.project, d = store.derived, boq = applyPrices(computeBOQ(project, d), project.ext.materials?.prices), b = store.ext('budget', budgetInit()), cost = computeCost(project, d, boq);
    let tasks = []; try { tasks = sched?.computeSchedule(project, d) || []; } catch (e) { console.warn('공정 계산 실패', e); }
    let change = { amount: 0, days: 0, count: 0 }; try { change = changes?.changeTotals(store.ext('changes', { list: [] })) || change; } catch (e) { console.warn('설계변경 합계 실패', e); }
    const flow = addToFlow(cashFlow(cost, boq, tasks, sched?.orderPlan), lastWorkMonth(tasks), '승인된 설계변경', change.amount); // 월별 돈·대출 탭이 같이 쓴다
    return { ...ctx, store, project, d, boq, b, cost, tasks, flow, change, ui, save, redraw, go: setTab };
  };
  const save = fn => store.setExt('budget', fn, budgetInit());
  function setTab(t) { tab = t; draw(); }
  function draw() {
    if (!alive) return; const keep = document.activeElement?.id, s = state();
    head.replaceChildren(segmented(TABS.map(([v, l]) => [v, l]), tab, setTab, '예산 화면'));
    if (!s.boq.length) body.replaceChildren(note('info', h('p', '방이 없어서 계산할 게 없어. 평면부터 그려.'), h('p', h('a', { href: '#plan' }, '평면으로 가기'))));
    else body.replaceChildren(...[tab === 'sum' && s.d.areas.gross <= 33 && note('info', h('p', '33㎡ 이하 작은 집은 평당 값이 크게 나와. 정화조, 수도 인입, 울타리처럼 크기와 상관없는 돈이 그대로 들어가서야. 농막이나 쉼터라면 안 쓰는 품목을 자재 화면에서 0원으로 고쳐.')), TABS.find(t => t[0] === tab)[2](s)].flat().filter(Boolean));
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
    modal({ title: '계산 근거', wide: true, body: h('div', h('p', `확인일 ${fmt.date(COST_AS_OF)}. "법령 원문" 화면에 실린 조문은 현행 전문과 대조했고, 나머지는 검색으로 본 내용이야. 세금 신고 전에 시·군 세무과에 한 번 더 물어봐.`),
      h('ul.b-src', SOURCES.map(s => h('li', h('span.badge.' + (s.ok ? 'ok' : 'warn'), s.ok ? '확인함' : '확인 필요'), h('div', h('p', s.text), h('small', s.law, s.url && [' · ', h('a', { href: s.url, target: '_blank', rel: 'noopener' }, '출처')])))))) });
  }
  const off = store.subscribe(redraw); draw();
  return () => { alive = false; redraw.stop(); off(); };
}
