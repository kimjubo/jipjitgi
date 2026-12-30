// 판정 목록과 입력칸 묶음: 구조·단열 두 탭이 같이 쓴다
import { h, icon, badge, segmented } from '../core/ui.js';
const RANK = { fail: 0, warn: 1, info: 2, ok: 3 };
export const count = rs => rs.reduce((c, r) => (c[r.status]++, c), { ok: 0, warn: 0, fail: 0, info: 0 });
/** 판정 목록. draw(rows)로 다시 그린다. 펼친 줄과 포커스는 유지 */
export function resultList(title) {
  const el = h('div.results'), open = new Set(); let filter = 'all', rows = [];
  function draw(rs = rows) {
    rows = rs; const c = count(rs), act = document.activeElement?.closest?.('.results') === el ? document.activeElement.closest('details')?.dataset.id : null;
    const shown = rs.filter(r => filter === 'all' || r.status === 'fail' || r.status === 'warn'), groups = [...new Set(shown.map(r => r.group))];
    el.replaceChildren(h('div.head', h('h2', title), segmented([['all', `전체 ${rs.length}`], ['todo', `고칠 것·주의 ${c.fail + c.warn}`]], filter, v => { filter = v; draw(); }, '판정 거르기')),
      shown.length ? h('div', groups.map(g => h('section', h('h3', g), shown.filter(r => r.group === g).sort((a, b) => RANK[a.status] - RANK[b.status]).map(one)))) : h('p.mute', '고칠 것도 주의할 것도 없어.'));
    if (act) el.querySelector(`details[data-id="${CSS.escape(act)}"] summary`)?.focus({ preventScroll: true });
  }
  const one = r => h('details', { open: open.has(r.id), dataset: { id: r.id }, ontoggle: e => e.target.open ? open.add(r.id) : open.delete(r.id) },
    h('summary', badge(r.status), h('b', r.title), h('span.val', r.value), h('span.lim', r.limit), icon('right', 16)),
    h('div.why', h('p', r.why), r.fix && h('p', h('b', '이렇게 해 '), r.fix), r.calc.length > 0 && h('div.calc', h('h4', '계산 과정'), h('ol', r.calc.map(t => h('li', t)))),
      h('p.mute', '근거: ' + r.law, r.src === 'checked' ? ` · 검색 자료로 대조 ${r.asOf}` : ' · 숫자를 원문으로 확인 못 했어. 확인 필요')));
  return { el, draw };
}
/** 숫자·선택 입력을 상태와 묶기. sync()는 포커스 없는 칸만 맞춘다 */
export function binder(field) {
  const all = [];
  return { add(label, get, set, opt = {}) { const el = field(label, { ...opt, value: get(), onchange: v => { if (opt.type === 'number' && !Number.isFinite(v)) return; set(v); } });
      all.push(() => { if (document.activeElement === el.input && opt.type === 'number') return; const v = get(); if (opt.type === 'checkbox') el.input.checked = !!v; else { if (el.input.tagName === 'SELECT' && ![...el.input.options].some(o => o.value === String(v))) el.input.append(h('option', { value: String(v) }, `직접 입력 (${v})`)); el.input.value = String(v); } }); all.at(-1)(); return el; },
    sync() { all.forEach(f => f()); } };
}
