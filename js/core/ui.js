import { PYEONG } from './model.js';
/** h('div.cls#id', {onclick, style:{}, dataset:{}}, ...children) → 엘리먼트. 문자열 자식은 항상 텍스트(XSS 안전) */
export function h(sel, props, ...kids) {
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { if (props != null) kids.unshift(props); props = {}; }
  const [, tag, rest] = sel.match(/^([a-z0-9]*)(.*)$/i), el = document.createElement(tag || 'div');
  rest.replace(/([.#])([^.#]+)/g, (_, k, v) => k === '.' ? el.classList.add(v) : (el.id = v));
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') for (const s in v) s.startsWith('--') ? el.style.setProperty(s, v[s]) : (el.style[s] = v[s]);
    else if (k === 'dataset') Object.assign(el.dataset, v); else if (k === 'class') el.className += ' ' + v;
    else if (k === 'html') el.innerHTML = v; // 직접 쓴 고정 마크업에만
    else if (k in el && !['list','form','type','role'].includes(k)) el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat(9).filter(k => k != null && k !== false)); return el;
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
const nf = (n, d = 0) => Number(n || 0).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const fmt = {
  n: nf, m: mm => nf(mm / 1000, 2) + 'm', m2: (a, d = 1) => nf(a, d) + '㎡', py: (a, d = 1) => nf(a / PYEONG, d) + '평', area: a => `${nf(a, 1)}㎡ (${nf(a / PYEONG, 1)}평)`,
  won: w => nf(Math.round(w)) + '원',
  man: w => { const m = Math.round(w / 1e4), e = Math.floor(m / 1e4), r = m % 1e4; return m < 0 ? '-' + fmt.man(-w) : (e ? `${nf(e)}억${r ? ' ' + nf(r) + '만' : ''}` : nf(m) + '만') + '원'; },
  date: d => { d = new Date(d); return isNaN(d) ? '-' : `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')}`; },
  iso: d => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }, // 로컬 날짜
  parse: s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
};
const P = { chev:'M9 5l7 7-7 7', more:'M5 12h.01M12 12h.01M19 12h.01', help:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.8h.01', back:'M15 5l-7 7 7 7', home:'M3 11l9-7 9 7v9h-6v-6H9v6H3z', site:'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', plan:'M3 3h18v18H3zM3 12h8M11 3v5M11 12v9M11 16h10', cube:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10', sheet:'M5 2h10l4 4v16H5zM15 2v4h4M8 12h8M8 16h8', check:'M4 12l5 5L20 6',
  gauge:'M4 18a9 9 0 1 1 16 0M12 14l4-5', cart:'M3 4h2l3 11h10l3-8H6M9 20h.01M17 20h.01', won:'M3 6l4 12 5-12 5 12 4-12M2 11h20', cal:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4', hammer:'M14 4l6 6-3 3-6-6zM12 9L3 18l3 3 9-9', people:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-5 3-7 7-7s7 2 7 7M16 3a4 4 0 0 1 0 8M18 14c3 1 4 3 4 7',
  log:'M4 3h16v18H4zM8 8h8M8 12h8M8 16h5', book:'M4 4c4-1 6 0 8 2 2-2 4-3 8-2v15c-4-1-6 0-8 2-2-2-4-3-8-2zM12 6v15', chat:'M3 4h18v13H9l-6 4z', undo:'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3', redo:'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h3', plus:'M12 4v16M4 12h16', x:'M5 5l14 14M19 5L5 19', trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15', down:'M12 3v13M6 11l6 6 6-6M4 21h16', copy:'M8 8h13v13H8zM16 8V3H3v13h5', edit:'M4 20l1-5L16 4l4 4L9 19z', warn:'M12 3l10 18H2zM12 10v5M12 18h.01', info:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01', menu:'M3 6h18M3 12h18M3 18h18', folder:'M3 5h7l2 3h9v12H3z', right:'M9 5l7 7-7 7', left:'M15 5l-7 7 7 7', eye:'M2 12c4-8 16-8 20 0-4 8-16 8-20 0zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', search:'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15 15l6 6', sun:'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', ruler:'M2 8h20v8H2zM6 8v4M10 8v4M14 8v4M18 8v4', bolt:'M13 2L4 14h7l-1 8 9-12h-7z', drop:'M12 3c5 6 7 9 7 12a7 7 0 0 1-14 0c0-3 2-6 7-12z' };
export function icon(name, size = 20) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true'); s.classList.add('ic'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[name] || P.info); s.append(p); return s; }
export function btn(label, onclick, { icon: ic, kind = '', title, disabled } = {}) { return h('button.btn' + (kind ? '.' + kind : '') + (label ? '' : '.ico'), { type: 'button', onclick, title: title || null, 'aria-label': label ? null : title, disabled }, ic && icon(ic, 18), label); }
let tEl; export function toast(msg, kind = '') { tEl?.remove(); tEl = h('div.toast' + (kind ? '.' + kind : ''), { role: 'status' }, msg); document.body.append(tEl); const me = tEl; setTimeout(() => me.remove(), 3200); }
/** modal({title, body:Node|string, actions:[{label, kind, value}], wide}) → Promise<value|null>. body 안 입력은 호출자가 참조로 읽는다 */
export function modal({ title, body, actions = [{ label: '닫기', value: null }], wide } = {}) {
  return new Promise(res => { const d = h('dialog.modal' + (wide ? '.wide' : '')), done = v => { d.close(); d.remove(); res(v); };
    d.append(h('header', h('h3', title), btn('', () => done(null), { icon: 'x', kind: 'ghost', title: '닫기' })), h('div.body', body), h('footer', actions.map(a => btn(a.label, () => done(a.value), { kind: a.kind || '' }))));
    d.addEventListener('cancel', e => { e.preventDefault(); done(null); }); d.addEventListener('click', e => { if (e.target === d) done(null); }); document.body.append(d); d.showModal(); });
}
export const confirmBox = (title, msg, ok = '확인') => modal({ title, body: h('p', msg), actions: [{ label: '취소', value: false }, { label: ok, value: true, kind: 'primary' }] });
/** 라벨+입력. field('층고', {type:'number', value, min, step, suffix:'mm', onchange:v=>}) / options:[['값','라벨']] 주면 select */
let fid = 0; export function field(label, { type = 'text', value = '', options, suffix, hint, onchange, id, ...rest } = {}) {
  id = id || 'fld' + (++fid); let c;
  const val = () => type === 'number' ? Number(c.value) : type === 'checkbox' ? c.checked : c.value, fire = () => onchange?.(val());
  if (options) { c = h('select', { id, onchange: fire }, options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(value) }, l); })); }
  else if (type === 'textarea') c = h('textarea', { id, value, onchange: fire, ...rest });
  else c = h('input', { id, type, onchange: fire, ...(type === 'checkbox' ? { checked: !!value } : { value }), ...rest });
  if (!options && type !== 'textarea') c.setAttribute('type', type);
  const el = h('div.field' + (type === 'checkbox' ? '.check' : ''), h('label', { htmlFor: id }, label), h('div.ctl', c, suffix && h('span.suf', suffix)), hint && h('small', hint)); el.input = c; el.value = val; return el;
}
export const badge = (status, text) => h('span.badge.' + status, text || { ok: '통과', warn: '주의', fail: '위반', info: '확인' }[status]);
/** 머리: 큰 제목, 한 문장, 으뜸 단추 하나. 나머지 단추가 둘 넘으면 저절로 더 보기(⋯)로 들어간다 */
export const pageHead = (title, lead, ...actions) => { const L = actions.flat().filter(Boolean), sub = L.filter(a => a.matches?.('button.btn:not(.primary)')), rest = L.filter(a => !sub.includes(a));
  return h('header.pagehead', h('div', h('h1', title), lead && h('p', lead)), L.length ? h('div.actions', rest, sub.length > 1 ? menu(sub) : sub) : null); };
/** 더 보기(⋯). items = btn() 들 또는 [{label, icon, onclick, kind}]. 누르면 닫힌다 */
export function menu(items, { title = '더 보기', label, icon: ic = 'more' } = {}) {
  const box = h('div.menu', { role: 'group', 'aria-label': title, hidden: true }), wrap = h('div.menuwrap');
  const set = on => { box.hidden = !on; b.setAttribute('aria-expanded', String(on)); if (on) { box.style.right = '0'; box.style.left = 'auto'; const r = box.getBoundingClientRect(); if (r.left < 8) { box.style.left = '0'; box.style.right = 'auto'; } addEventListener('pointerdown', out, true); } else removeEventListener('pointerdown', out, true); };
  const out = e => { if (!wrap.contains(e.target)) set(false); }, b = btn(label || '', () => set(box.hidden), { icon: ic, title });
  b.setAttribute('aria-expanded', 'false'); b.classList.add('menubtn'); box.append(...items.filter(Boolean).map(i => i instanceof Node ? i : btn(i.label, i.onclick, { icon: i.icon, kind: i.kind || '' })));
  box.addEventListener('click', e => { if (e.target.closest('button,a')) set(false); }); wrap.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); e.preventDefault(); set(false); b.focus(); } }); wrap.append(b, box); return wrap;
}
/** 묶음 목록. group('제목', [row(...), 아무 노드], '아래 설명') */
export const group = (title, rows, foot) => h('section.group', title && h('h2', title), h('div.rows', rows), foot && h('p.foot', foot));
/** 묶음 한 줄. onclick 이 있으면 단추가 되고 오른쪽 꺾쇠가 붙는다. control=오른쪽에 둘 입력칸·스위치 */
export function row({ title, sub, value, icon: ic, onclick, control, badge: bd, current }) {
  const kids = [ic && icon(ic, 22), h('span.r-t', h('b', title), sub && h('small', sub)), bd, value != null && value !== '' && h('span.r-v', value), control, onclick && icon('chev', 16)];
  return onclick ? h('button.r', { type: 'button', onclick, 'aria-current': current ? 'true' : null }, kids) : h('div.r', kids);
}
/** 접어 두는 자세한 내용 */
export const more = (title, ...kids) => h('details.more', h('summary', h('span', title), icon('chev', 16)), h('div.more-b', kids));
export const note = (kind, ...kids) => h('div.note.' + kind, icon(kind === 'info' ? 'info' : 'warn', 18), h('div', kids));
/** segmented([['a','라벨']], cur, v=>) */
export const segmented = (opts, cur, on, label = '보기 선택') => h('div.seg', { role: 'group', 'aria-label': label }, opts.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => on(v) }, l)));
