// 공정률: 첫 화면 알림 + 공정률 화면(누적 곡선, 단계별 막대)
import { h, btn, note, fmt, more } from '../core/ui.js';
import { progressNow, stageProgress, progressCurve, finishForecast, hasRecords, LATE_LIMIT } from '../engine/progress.js';
import { toDate } from '../engine/schedule.js';
const pct = v => fmt.n(v, 1) + '%', md = d => `${d.getMonth() + 1}.${d.getDate()}`, NS = 'http://www.w3.org/2000/svg';
const s = (tag, at, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
export const gapText = g => g < 0 ? `${fmt.n(-g, 1)}% 늦음` : g > 0 ? `${fmt.n(g, 1)}% 빠름` : '계획대로';

/** 화면에 필요한 값 한 묶음. fixed=준비 시작일을 정했는지(안 정하면 계획이 날마다 오늘로 밀려 비교가 안 된다) */
export function progressData({ tasks, records, today, fixed, change }) {
  const days = Number(change?.days) || 0; return { on: hasRecords(records), fixed, days, tasks, records, today, now: progressNow(tasks, records, today), end: finishForecast(tasks, days) };
}

/** 첫 화면에 꼭 보여야 하는 것만: 설계변경으로 밀린 준공일, 늦은 공정과 막고 있는 작업. 없으면 null */
export function progressNote(p, onOpen) {
  const { now, end } = p, out = [];
  if (p.days !== 0) out.push(note('info', `승인된 설계변경 ${p.days > 0 ? `${p.days}일을 더하면` : `${-p.days}일을 빼면`} 예상 준공일은 ${fmt.date(end.forecast)}. 여기 날짜에는 아직 안 들어 있어. 작업 기간을 이미 늘렸으면 두 번 센 거야.`));
  if (p.on && p.fixed && now.late) out.push(note('warn', h('p', `계획보다 ${fmt.n(-now.gap, 1)}% 늦어.${now.causes.length ? ' 이 작업이 막고 있어.' : ''}`), now.causes.length > 0 && h('div.act', now.causes.slice(0, 3).map(c => btn(`${c.name} ${c.days}일 밀림`, () => onOpen(c.id))))));
  return out;
}

/** 공정률 화면 */
export function progressTab(p, onOpen) {
  const { now, end } = p, curve = progressCurve(p.tasks, p.records, p.today), stages = stageProgress(p.tasks, p.records, p.today);
  if (!curve) return h('p.mute', '공사 작업이 없어');
  return h('div.progtab', h('section.hero', h('p', '지금까지'), h('strong', pct(now.actual)), h('p.sub', !p.fixed ? '준비 시작일을 정해. 그래야 계획과 비교할 수 있어.' : now.plan === 0 && now.actual === 0 ? '아직 공사 전이라 0%야. 설계와 신고 기간은 공정률에 안 넣어.' : `계획은 ${pct(now.plan)}. ${now.gap ? gapText(now.gap) + '.' : '계획대로야.'}`, p.days !== 0 && p.fixed && ` 변경을 넣은 준공일은 ${fmt.date(end.forecast)}(${end.slip > 0 ? `계획보다 ${end.slip}일 늦음` : end.slip < 0 ? `계획보다 ${-end.slip}일 빠름` : '계획대로'}).`)), h('div.warns', progressNote(p, onOpen)),
    h('section', h('h2', '쌓인 공정률'), h('div.legend', h('span', h('i.ln'), '실제'), p.fixed && h('span', h('i.ln.plan'), '계획')), chart(curve, p.fixed), table(curve, p.fixed)),
    h('section', h('h2', '단계별'), p.fixed && h('div.legend', h('span', h('i.tickkey'), '오늘까지 계획')),
      h('ul.stbars', stages.map(x => h('li', { title: p.fixed ? `${x.name}: 실제 ${pct(x.actual)}, 계획 ${pct(x.plan)}` : `${x.name}: 실제 ${pct(x.actual)}` }, h('span.nm', x.name), h('span.track', { 'aria-hidden': 'true' }, h('i.fill', { style: { width: x.actual + '%' } }), p.fixed && h('i.tick', { style: { left: x.plan + '%' } })), h('b', fmt.n(x.actual) + '%'), p.fixed && h('small', `계획 ${fmt.n(x.plan)}%`))))),
    h('p.mute.how', `작업 일수로 잰 어림이야. 양생, 건조, 공장 제작, 관청 처리처럼 기다리는 날과 설계·신고 기간은 뺐어. 진행 중인 작업은 지난 날수만큼 치고, 끝냄을 적어야 100%가 돼. 계획보다 ${LATE_LIMIT}% 넘게 늦으면 알려 줘. 돈을 줄 때는 현장에서 실제로 된 만큼 확인해.`));
}

function table({ plan, actual, today }, fixed) { // 달마다 마지막 날 + 오늘
  const rows = plan.filter((q, i) => q.n === today || i === plan.length - 1 || toDate(q.n + 1).getDate() === 1);
  return more('숫자로 보기', h('div.scroll', h('table', h('thead', h('tr', h('th', '날짜'), h('th.num', '실제'), fixed && h('th.num', '계획'))), h('tbody', rows.map(q => h('tr', h('td', fmt.date(toDate(q.n)) + (q.n === today ? ' 오늘' : '')), h('td.num', q.n <= today ? pct(actual[q.n - plan[0].n].v) : '-'), fixed && h('td.num', pct(q.v))))))));
}

function chart(c, fixed) {
  const box = h('div.curve'), tip = h('div.ctip', { hidden: true, role: 'status' }), H = 260, L = 44, R = 16, T = 14, B = 28; let last = 0, at = null;
  const last1 = c.actual.at(-1), label = `누적 공정률 곡선. ${last1 ? `실제 ${pct(last1.v)}` : '실제 기록은 공사 시작 뒤부터'}${fixed ? `, 계획은 ${fmt.date(toDate(c.to))}까지` : ''}`;
  function paint() {
    const W = Math.round(box.clientWidth); if (!W || W === last) return; last = W;
    const x = n => L + (n - c.from) / Math.max(1, c.to - c.from) * (W - L - R), y = v => T + (100 - v) / 100 * (H - T - B), line = a => a.map((q, i) => `${i ? 'L' : 'M'}${x(q.n).toFixed(1)} ${y(q.v).toFixed(1)}`).join('');
    const g = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label, tabindex: 0 });
    for (const v of [0, 25, 50, 75, 100]) g.append(s('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v + '%'));
    let px = -99; for (let n = c.from; n <= c.to; n++) { const d = toDate(n); if (d.getDate() !== 1 || x(n) - px < 52 || x(n) > W - R - 20) continue; px = x(n); g.append(s('text', { x: px, y: H - 8, 'text-anchor': 'middle' }, d.getMonth() ? `${d.getMonth() + 1}월` : `${d.getFullYear()}년`)); }
    if (fixed) g.append(s('path', { class: 'plan', d: line(c.plan) }));
    if (last1) { g.append(s('path', { class: 'wash', d: `${line(c.actual)}L${x(last1.n)} ${y(0)}L${x(c.from)} ${y(0)}Z` }), s('path', { class: 'act', d: line(c.actual) }));
      const right = x(last1.n) > W - 110; g.append(s('circle', { class: 'dot', cx: x(last1.n), cy: y(last1.v), r: 5 }), s('text', { class: 'end', x: x(last1.n) + (right ? -10 : 10), y: Math.min(y(0) - 6, y(last1.v) + (right ? -10 : 16)), 'text-anchor': right ? 'end' : 'start' }, `오늘 ${pct(last1.v)}`)); }
    const cross = s('line', { class: 'cross', y1: T, y2: H - B, visibility: 'hidden' }); g.append(cross);
    const show = n => { at = Math.max(c.from, Math.min(c.to, n)); const i = at - c.from, X = x(at); cross.setAttribute('x1', X); cross.setAttribute('x2', X); cross.setAttribute('visibility', 'visible');
      tip.replaceChildren(h('span', fmt.date(toDate(at))), ...[c.actual[i] && ['실제', '', c.actual[i].v], fixed && ['계획', '.plan', c.plan[i].v]].filter(Boolean).map(([k, cl, v]) => h('div', h('i.ln' + cl), h('b', pct(v)), h('span', k)))); tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, X + (X > W / 2 ? -tip.offsetWidth - 10 : 10))) + 'px'; };
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); }, move = e => show(Math.round(c.from + (e.clientX - g.getBoundingClientRect().left - L) / (W - L - R) * (c.to - c.from)));
    g.addEventListener('pointermove', move); g.addEventListener('pointerdown', move); g.addEventListener('pointerleave', hide); g.addEventListener('blur', hide);
    g.addEventListener('focus', () => { if (tip.hidden) show(at ?? Math.min(c.today, c.to)); });
    g.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1, PageUp: -30, PageDown: 30 }[e.key]; if (d) { e.preventDefault(); show((at ?? c.today) + d); } else if (e.key === 'Escape') hide(); });
    box.replaceChildren(g, tip); tip.hidden = true;
  }
  new ResizeObserver(() => { if (box.isConnected) paint(); }).observe(box); // 상자가 사라지면 관찰도 함께 버려진다
  return box;
}
