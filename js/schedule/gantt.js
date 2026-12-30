// 간트: 왼쪽 작업명 고정, 가로 스크롤. 일 번호 × 확대율(px/일)로 배치한다.
import { h, icon } from '../core/ui.js';
import { STAGES } from '../data/stages.js';
import { dn, toDate, weatherBands, holidayName } from '../engine/schedule.js';
export const ZOOMS = { month: 4, week: 11, day: 30 };
const md = d => `${d.getMonth() + 1}.${d.getDate()}`;

export function gantt({ tasks, orders, today, climate, zoom, closed, onToggle, onOpen, selected, onlyCritical }) {
  const px = ZOOMS[zoom], a0 = Math.min(...tasks.map(t => dn(t.start))), b0 = Math.max(...tasks.map(t => dn(t.end))), from = a0 - (zoom === 'month' ? 6 : 3), to = b0 + (zoom === 'month' ? 24 : 14), W = (to - from + 1) * px, x = n => (n - from) * px;
  const head = h('div.g-head'), months = h('div.g-months'), sub = h('div.g-days');
  for (let n = from; n <= to;) { const d = toDate(n), end = dn(new Date(d.getFullYear(), d.getMonth() + 1, 1)), stop = Math.min(end, to + 1), w = (stop - n) * px; months.append(h('div.g-month', { style: { left: x(n) + 'px', width: w + 'px' } }, h('span', w > 78 ? `${d.getFullYear()}년 ${d.getMonth() + 1}월` : w > 34 ? `${d.getMonth() + 1}월` : ''))); n = stop; }
  if (zoom !== 'month') for (let n = from; n <= to; n++) { const d = toDate(n), sun = d.getDay() === 0 || holidayName(n); if (zoom === 'day' || d.getDay() === 1) sub.append(h('span' + (sun ? '.off' : ''), { style: { left: x(n) + 'px', width: px * (zoom === 'day' ? 1 : 7) + 'px' }, title: holidayName(n) || null }, zoom === 'day' ? String(d.getDate()) : md(d))); }
  head.append(months, sub);
  const bg = h('div.g-bg', { 'aria-hidden': 'true' });
  for (const b of weatherBands(from, to, climate)) bg.append(h('div.g-band.' + b.kind, { style: { left: x(b.from) + 'px', width: (b.to - b.from + 1) * px + 'px' } }, h('span', b.kind === 'rain' ? '장마(평년)' : '겨울')));
  for (let n = from; n <= to; n++) { const d = toDate(n); if (d.getDate() === 1) bg.append(h('i.g-ml', { style: { left: x(n) + 'px' } })); if (zoom === 'day' && (d.getDay() === 0 || holidayName(n))) bg.append(h('i.g-off', { style: { left: x(n) + 'px', width: px + 'px' } })); }
  if (today >= from && today <= to) bg.append(h('i.g-today', { style: { left: x(today) + px / 2 + 'px' } }));
  const body = h('div.g-body'), sel = tasks.find(t => t.id === selected), linked = new Set(sel ? [...sel.deps, ...tasks.filter(t => t.deps.includes(sel.id)).map(t => t.id)] : []);
  for (const s of STAGES) {
    const ts = tasks.filter(t => t.stage === s.id && (!onlyCritical || t.critical)); if (!ts.length) continue;
    const a = Math.min(...ts.map(t => dn(t.start))), b = Math.max(...ts.map(t => dn(t.end))), shut = closed.has(s.id), done = ts.filter(t => t.status === 'done').length;
    body.append(h('div.g-row.g-stage', h('button.g-name', { type: 'button', 'aria-expanded': String(!shut), onclick: () => onToggle(s.id), title: s.desc }, icon('right', 16), h('b', s.name), h('span.cnt', `${done}/${ts.length}`)),
      h('div.g-track', h('i.g-sum', { style: { left: x(a) + 'px', width: (b - a + 1) * px + 'px' } }), shut && h('span.g-lab', { style: { left: x(b + 1) + 6 + 'px' } }, `${md(toDate(a))}~${md(toDate(b))}`))));
    if (!shut) for (const t of ts) {
      const p = dn(t.start), q = dn(t.end), w = Math.max(px, (q - p + 1) * px), cls = (t.status === 'done' ? '.done' : t.status === 'late' ? '.late' : t.critical ? '.crit' : '') + (t.status === 'doing' ? '.doing' : ''), order = orders.filter(o => o.taskId === t.id && !o.started);
      const label = `${t.name}, ${md(t.start)}부터 ${md(t.end)}까지${t.critical ? ', 주공정' : ''}${t.hold ? ', 검측' : ''}`;
      body.append(h('div.g-row' + (t.id === selected ? '.sel' : linked.has(t.id) ? '.link' : ''), { dataset: { id: t.id } }, h('button.g-name', { type: 'button', onclick: () => onOpen(t.id), title: t.name }, h('span', t.name), t.hold && h('i.g-hold', { title: '멈춤점: 확인받고 넘어가' })),
        h('div.g-track', t.float > 0 && t.status !== 'done' && h('i.g-float', { style: { left: x(q + 1) + 'px', width: t.float * px + 'px' } }), order.map(o => dn(o.order) >= from && h('i.g-order', { style: { left: x(dn(o.order)) + 'px' }, title: `${md(o.order)} 주문: ${o.names.join(', ')}` })),
          h('button.g-bar' + cls, { type: 'button', tabIndex: -1, 'aria-label': label, title: label, onclick: () => onOpen(t.id), style: { left: x(p) + 'px', width: w + 'px' } }), h('span.g-lab', { style: { left: x(p) + w + 6 + 'px' } }, `${md(t.start)}${t.days > 1 ? '~' + md(t.end) : ''}`))));
    }
  }
  const inner = h('div.g-inner', { style: { '--gw': W + 'px' } }, h('div.g-row.g-top', h('div.g-name', '작업'), head), bg, body), el = h('div.gantt', { tabIndex: 0, role: 'region', 'aria-label': '공정표. 좌우로 밀어서 봐' }, inner);
  el.goto = n => { el.scrollLeft = Math.max(0, x(n) - 80); }; return el;
}
