// 업체: 사람 찾기·견적·계약·돈 세 칸. 바뀐 공사, 보증서, 연락처, 내 책임, 건축사에게 보내기는 안쪽 화면
import { settled } from '../core/settle.js';
import { h, btn, segmented, pageHead, menu } from '../core/ui.js';
import { computeBOQ, applyPrices } from '../engine/boq.js';
import { computeCost, costOptions } from '../engine/cost.js';
import { permitPath } from '../engine/rules.js';
import { baselines } from '../team/scope.js';
import { packInit } from '../team/package-doc.js';
import { peopleTab, showSources } from '../team/people.js';
import { quotesTab } from '../team/quotes.js';
import { payTab } from '../team/pay.js';
import { changesTab } from '../team/changes-tab.js';
import { bondTab } from '../team/bond-tab.js';
import { contactsTab } from '../team/contacts.js';
import { dutyTab } from '../team/duty.js';
import { packTab } from '../team/pack.js';
import { hero } from '../team/parts.js';

/** 위쪽은 세 칸만. 나머지는 줄이나 ⋯ 로 들어가는 안쪽 화면이고 [열쇠, 이름, 그리는 함수, 돌아갈 곳] */
const TOP = [['people', '사람 찾기', peopleTab], ['quotes', '견적', quotesTab], ['pay', '계약·돈', payTab]];
const INNER = [['changes', '바뀐 공사', changesTab, 'pay'], ['bond', '돈 지키기', bondTab, 'pay'], ['contacts', '연락처', contactsTab, 'people'], ['duty', '내 책임', dutyTab, 'people'], ['pack', '건축사에게 보내기', packTab, 'people']], ALL = [...TOP, ...INNER];
export const teamInit = () => ({ people: {}, quotes: [], pay: {}, pre: {}, contacts: [], filed: {}, pack: packInit() });
/** 시작 도우미에 넣은 예산을 검토 요청서 빈칸에 보여 준다. 여기서 직접 고친 값이 먼저 */
const withBudget = (t, p) => { if (t.pack.limit == null) t.pack.limit = p.ext.start?.answers?.budget || null; return t; };
const last = { tab: 'people', ui: {} }; // 다른 화면에 갔다 와도 보던 탭 유지(저장 안 함)

export async function mount(root, ctx) {
  const { store } = ctx, ui = last.ui; let alive = true, sched = null, cache = { key: null };
  const head = h('div'), body = h('div.t-body'); root.append(head, body);
  try { sched = await import('../engine/schedule.js'); } catch (e) { console.warn('공정표 없음', e); }
  if (!alive) return;

  function state() {
    const project = store.project, d = store.derived;
    if (cache.key !== project) {
      const boq = applyPrices(computeBOQ(project, d), project.ext.materials?.prices), cost = computeCost(project, d, boq); let tasks = [];
      try { tasks = sched?.computeSchedule(project, d) || []; } catch (e) { console.warn('공정 계산 실패', e); }
      cache = { key: project, boq, cost, tasks, base: baselines(project, d), path: permitPath(project, d), mode: costOptions(project, d).mode };
    }
    return { ...ctx, store, project, d, ...cache, team: withBudget(store.ext('team', teamInit()), project), ui, redraw, alive: () => alive, save: fn => store.setExt('team', fn, teamInit()), go: ctx.go, tab: setTab, from: last.from };
  }
  function setTab(t) { last.from = last.tab; last.tab = t; draw(); window.scrollTo(0, 0); }
  function draw() {
    if (!alive) return; const keep = document.activeElement?.id, scroll = body.querySelector('[data-keep]')?.scrollLeft, s = state(), cur = ALL.find(t => t[0] === last.tab) || TOP[0];
    const inner = INNER.includes(cur), to = inner && ALL.find(t => t[0] === (last.from && last.from !== cur[0] && TOP.some(x => x[0] === last.from) ? last.from : cur[3]));
    if (head.dataset.t !== cur[0]) { head.dataset.t = cur[0]; head.replaceChildren(...(inner ? [h('div.back', btn(to[1], () => setTab(to[0]), { icon: 'left', kind: 'ghost' })), h('h1', cur[1])]
      : [pageHead('업체', null, menu([btn('연락처', () => setTab('contacts'), { icon: 'people' }), btn('내 책임', () => setTab('duty'), { icon: 'check' }), btn('건축사에게 보내기', () => setTab('pack'), { icon: 'sheet' }), btn('근거 보기', showSources, { icon: 'info' })])), h('div.t-tabs', segmented(TOP.map(([v, l]) => [v, l]), cur[0], setTab, '업체 화면'))])); }
    if (!s.boq.length) body.replaceChildren(hero({ title: '평면부터 그려', text: '방이 있어야 물량과 견적을 만들 수 있어.', actions: [btn('평면으로 가기', () => ctx.go('plan'), { kind: 'primary' })] }));
    else body.replaceChildren(...[cur[2](s)].flat(9).filter(Boolean));
    if (scroll) { const el = body.querySelector('[data-keep]'); if (el) el.scrollLeft = scroll; }
    if (keep) document.getElementById(keep)?.focus({ preventScroll: true });
  }
  const redraw = settled(draw); // 입력칸을 떠나는 포커스 이동이 끝난 뒤에
  const off = store.subscribe(redraw); draw();
  return () => { alive = false; redraw.stop(); off(); };
}
