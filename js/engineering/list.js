// 맨 위 답, 판정 목록, 입력칸 묶음: 구조·단열 두 탭이 같이 쓴다
import { h, icon, badge, group, more } from '../core/ui.js';
export const count = rs => rs.reduce((c, r) => (c[r.status]++, c), { ok: 0, warn: 0, fail: 0, info: 0 });
/** 맨 위 답 한 줄. tone: fail | '' */
export const answer = (text, sub, tone) => h('header.answer' + (tone ? '.' + tone : ''), h('h2', text), sub && h('p', sub));
/** 판정 목록. 걸린 것만 펼쳐 놓고 나머지는 한 줄로 접는다. draw(rows)로 다시 그리고, 펼친 줄과 포커스는 유지 */
export function resultList() {
  const el = h('div.results'), seen = new Map(); let okOpen = false;
  function draw(rs) {
    const act = document.activeElement?.closest?.('.results') === el ? document.activeElement.closest('[data-id]')?.dataset.id : null, of = (...k) => rs.filter(r => k.includes(r.status)), bad = of('fail'), warn = of('warn'), rest = of('ok', 'info');
    el.replaceChildren(...[bad.length && group('고칠 곳', bad.map(one)), warn.length && group('확인할 것', warn.map(one)), rest.length && fold(rest)].filter(Boolean));
    if (act) el.querySelector(`[data-id="${CSS.escape(act)}"] summary`)?.focus({ preventScroll: true });
  }
  const fold = rs => { const d = more(`통과와 참고 ${rs.length}개`, [...new Set(rs.map(r => r.group))].map(g => h('section', h('h3', g), h('div.rows', rs.filter(r => r.group === g).map(one))))); d.classList.add('rest'); d.open = okOpen; d.addEventListener('toggle', () => { okOpen = d.open; }); return d; };
  const one = r => h('details.res', { open: seen.get(r.id) ?? r.status === 'fail', dataset: { id: r.id }, ontoggle: e => seen.set(r.id, e.target.open) },
    h('summary', h('span.r-t', h('b', r.title), h('small', r.value)), r.status === 'fail' && badge('fail', '넘음'), icon('chev', 16)),
    h('div.why', r.fix && h('p.fix', r.fix), h('p', r.why), h('p.mute', `기준: ${r.limit}`), r.calc.length > 0 && h('details.calc', h('summary', '계산 과정'), h('ol', r.calc.map(t => h('li', t)))),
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
