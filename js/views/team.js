// 업체·견적: 사람 찾기, 견적 비교, 계약·지급, 설계변경·추가공사, 보증서, 연락처, 내 책임, 건축사 검토 패키지
import { settled } from '../core/settle.js';
import { h, note, segmented, pageHead } from '../core/ui.js';
import { computeBOQ, applyPrices } from '../engine/boq.js';
import { computeCost, costOptions } from '../engine/cost.js';
import { permitPath } from '../engine/rules.js';
import { baselines } from '../team/scope.js';
import { packInit } from '../team/package-doc.js';
import { peopleTab } from '../team/people.js';
import { quotesTab } from '../team/quotes.js';
import { payTab } from '../team/pay.js';
import { changesTab } from '../team/changes-tab.js';
import { bondTab } from '../team/bond-tab.js';
import { contactsTab } from '../team/contacts.js';
import { dutyTab } from '../team/duty.js';
import { packTab } from '../team/pack.js';

const TABS = [['people', '누가 필요해', peopleTab], ['quotes', '견적 비교', quotesTab], ['pay', '계약·돈 주기', payTab], ['changes', '바뀐 공사', changesTab], ['bond', '돈 지키기', bondTab], ['contacts', '연락처', contactsTab], ['duty', '내 책임', dutyTab], ['pack', '건축사에게 보내기', packTab]];
/** 위쪽 탭은 여섯 개만. 계약 뒤의 돈 이야기 셋은 한 탭 안에서 나눈다 */
const MONEY = ['pay', 'changes', 'bond'], TOP = TABS.filter(t => !MONEY.includes(t[0]) || t[0] === 'pay').map(([v, l]) => [v, l]), SUB = [['pay', '계약·지급'], ['changes', '바뀐 공사'], ['bond', '돈 지키기']];
export const teamInit = () => ({ people: {}, quotes: [], pay: {}, pre: {}, contacts: [], filed: {}, pack: packInit() });
/** 시작 도우미에 넣은 예산을 검토 요청서 빈칸에 보여 준다. 여기서 직접 고친 값이 먼저 */
const withBudget = (t, p) => { if (t.pack.limit == null) t.pack.limit = p.ext.start?.answers?.budget || null; return t; };
const last = { tab: 'people', ui: {} }; // 다른 화면에 갔다 와도 보던 탭 유지(저장 안 함)

export async function mount(root, ctx) {
  const { store } = ctx, ui = last.ui; let alive = true, sched = null, cache = { key: null };
  const head = h('div.t-tabs'), body = h('div.t-body'); root.append(pageHead('업체·견적'), head, body);
  try { sched = await import('../engine/schedule.js'); } catch (e) { console.warn('공정표 없음', e); }
  if (!alive) return;

  function state() {
    const project = store.project, d = store.derived;
    if (cache.key !== project) {
      const boq = applyPrices(computeBOQ(project, d), project.ext.materials?.prices), cost = computeCost(project, d, boq); let tasks = [];
      try { tasks = sched?.computeSchedule(project, d) || []; } catch (e) { console.warn('공정 계산 실패', e); }
      cache = { key: project, boq, cost, tasks, base: baselines(project, d), path: permitPath(project, d), mode: costOptions(project, d).mode };
    }
    return { ...ctx, store, project, d, ...cache, team: withBudget(store.ext('team', teamInit()), project), ui, redraw, alive: () => alive, save: fn => store.setExt('team', fn, teamInit()), go: ctx.go, tab: setTab };
  }
  function setTab(t) { last.tab = t; draw(); window.scrollTo(0, 0); }
  function draw() {
    if (!alive) return; const keep = document.activeElement?.id, scroll = body.querySelector('[data-keep]')?.scrollLeft, bar = head.querySelector('.seg')?.scrollLeft || 0, s = state();
    const money = MONEY.includes(last.tab); head.replaceChildren(...[segmented(TOP, money ? 'pay' : last.tab, setTab, '업체·견적 화면'), money && segmented(SUB, last.tab, setTab, '계약·돈 주기 안쪽')].filter(Boolean)); const seg = head.firstChild, cur = seg.querySelector('[aria-pressed=true]');
    seg.scrollLeft = bar; if (cur && (cur.offsetLeft - seg.offsetLeft < seg.scrollLeft || cur.offsetLeft - seg.offsetLeft + cur.offsetWidth > seg.scrollLeft + seg.clientWidth)) seg.scrollLeft = cur.offsetLeft - seg.offsetLeft - 24;
    if (!s.boq.length) body.replaceChildren(note('info', h('p', '방이 없어서 물량도 견적도 못 만들어. 평면부터 그려.'), h('p', h('a', { href: '#plan' }, '평면으로 가기'))));
    else body.replaceChildren(...[TABS.find(t => t[0] === last.tab)[2](s)].flat(9).filter(Boolean));
    if (scroll) { const el = body.querySelector('[data-keep]'); if (el) el.scrollLeft = scroll; }
    if (keep) document.getElementById(keep)?.focus({ preventScroll: true });
  }
  const redraw = settled(draw); // 입력칸을 떠나는 포커스 이동이 끝난 뒤에
  const off = store.subscribe(redraw); draw();
  return () => { alive = false; redraw.stop(); off(); };
}
