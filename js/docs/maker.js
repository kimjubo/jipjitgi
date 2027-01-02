// 문서 만들기: 목록 → 빈칸 입력 + 종이 미리보기 → 복사·저장
import { h, btn, field, note, toast, confirmBox, group, row, menu } from '../core/ui.js';
import { saveFile, copy } from '../core/files.js';
import { OFFICIAL } from './official.js';
import { CONTRACTS } from './contracts.js';
import { toBody, toHTML, toText, looksPrivate } from './render.js';
import { INIT } from './context.js';
export const TEMPLATES = [...OFFICIAL, ...CONTRACTS];
const GROUPS = [['관공서', '관공서에 낼 초안'], ['계약', '계약서'], ['현장', '현장에서 쓰는 문서']];
const titleOf = (t, c) => t.nameOf ? t.nameOf(c) : t.name;
const optionsOf = (f, c) => typeof f.options === 'function' ? f.options(c) : f.options;
/** 기본값: init → 선택지 첫 값 → 빈칸 */
const initial = (f, c) => { const o = optionsOf(f, c); return f.init ? f.init(c) : o && f.type !== 'checks' ? (Array.isArray(o[0]) ? o[0][0] : o[0]) : f.type === 'checks' ? [] : ''; };
export function valuesOf(t, c, saved = {}, mem = {}) {
  return Object.fromEntries(t.fields.map(f => { let v = f.mem ? mem[f.k] : saved[f.k]; const o = optionsOf(f, c); if (v !== undefined && o && f.type !== 'checks' && !o.some(x => String(Array.isArray(x) ? x[0] : x) === String(v))) v = undefined; return [f.k, v === undefined ? initial(f, c) : v]; }));
}

/** maker({store, getCtx, quiet, onPick, onBack}) → {el, open(id, direct), refresh()}. direct=서류에서 바로 온 것. 뒤로 누르면 서류로 간다 */
export function maker({ store, getCtx, quiet, onPick, onBack }) {
  const el = h('div.maker'), memory = {}; let cur = null, live = null, direct = false;
  const saved = id => store.ext('docs', INIT).forms[id] || {};
  const put = (id, k, v) => quiet(() => store.setExt('docs', o => { (o.forms[id] ||= {})[k] = v; }, INIT));
  const back = (label, on) => h('div.back', btn(label, on, { icon: 'left', kind: 'ghost' }));

  function list() {
    const c = getCtx();
    el.replaceChildren(back('서류', () => onBack?.()), h('h1', '문서 만들기'), h('p.lead', '아는 건 미리 채워 뒀어. 빈칸만 적으면 돼.'),
      ...GROUPS.map(([g, title]) => group(title, TEMPLATES.filter(t => t.group === g).map(t => row({ title: titleOf(t, c), sub: t.desc, onclick: () => open(t.id) })), g === '관공서' && '새 집의 설계도서는 원칙적으로 건축사가 작성해. 이 초안은 건축사에게 넘기거나 세움터에 옮겨 적어.')));
  }
  function open(id, from = false) { direct = from; cur = TEMPLATES.find(t => t.id === id) || null; onPick?.(cur?.id); cur ? edit() : list(); window.scrollTo(0, 0); }

  function edit() {
    const t = cur, c = getCtx(), mem = memory[t.id] ||= {}, v = valuesOf(t, c, saved(t.id), mem), ctl = {};
    const paper = h('div.paper', { tabIndex: 0, role: 'region', 'aria-label': '문서 미리보기' }), warns = h('div.warns', { role: 'status' });
    const blocks = () => t.build(v, c), name = titleOf(t, c), file = ext => `${name}_${c.p.meta.name || '우리집'}`.replace(/[\\/:*?"<>|\s]+/g, '_') + ext;
    const draw = () => { paper.innerHTML = toBody(blocks(), t.official); warns.replaceChildren(...(t.warn?.(v, c) || []).map(w => note('warn', w))); };
    const set = (f, value, commit) => {
      if ([].concat(value).some(looksPrivate)) { toast('주민등록번호는 적지 마. 출력한 뒤 손으로 적어.', 'bad'); if (ctl[f.k].input) ctl[f.k].input.value = ''; value = ''; commit = true; }
      v[f.k] = value; if (f.mem) mem[f.k] = value; else if (commit) put(t.id, f.k, value); draw(); };
    const inputs = t.fields.map(f => {
      if (f.type === 'checks') return h('fieldset.checks', h('legend', f.label), optionsOf(f, c).map(o => { const x = field(o, { type: 'checkbox', value: v[f.k].includes(o), onchange: on => set(f, optionsOf(f, c).filter(q => q === o ? on : v[f.k].includes(q)), true) }); return x; }));
      const { k, label, init, mem: m, hint, options, ...rest } = f; const x = field(label, { ...rest, options: optionsOf(f, c), value: v[k], hint: [hint, m && '저장 안 함'].filter(Boolean).join('. ') || null, onchange: q => set(f, q, true) });
      ctl[k] = x; if (!options) x.input.addEventListener('input', () => set(f, x.value(), false)); return x; });
    const save = (ext, make, mime) => saveFile(file(ext), make(), mime);
    const reset = async () => { if (!await confirmBox('자동값으로 되돌리기', '이 문서에 적은 내용이 지워져.', '되돌리기')) return; memory[t.id] = {}; quiet(() => store.setExt('docs', o => { delete o.forms[t.id]; }, INIT)); edit(); };
    el.replaceChildren(back(direct ? '서류' : '문서 만들기', () => direct ? onBack?.() : open(null)),
      h('div.mhead', h('h1', name), h('div.row', btn('워드로 저장', () => save('.doc', () => toHTML(name, blocks(), { official: t.official, word: true }), 'application/msword'), { kind: 'primary', title: '.doc 파일로 저장' }), h('span.peek', btn('미리보기', () => paper.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }))),
        menu([btn('글 복사', () => copy(toText(blocks(), t.official)), { icon: 'copy' }), btn('웹문서로 저장', () => save('.html', () => toHTML(name, blocks(), { official: t.official }), 'text/html'), { icon: 'down', title: '.html 파일로 저장' }), btn('글로 저장', () => save('.txt', () => '\ufeff' + toText(blocks(), t.official), 'text/plain'), { icon: 'down', title: '.txt 파일로 저장' }), btn('자동값으로 되돌리기', reset, { icon: 'undo' })]))),
      h('div.mbody', h('div.mform', inputs, t.note && h('p.mute', t.note)), h('div.mview', warns, paper)));
    live = draw; draw();
  }
  list();
  return { el, open, refresh() { if (el.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; cur ? edit() : list(); } };
}
