// 서류 화면: 지금 뗄 한 장 → 단계별 목록(지금 단계만 펼침). 한 장을 누르면 자세히 창. 문서 만들기·찾기는 안쪽 화면
import { h, icon, btn, field, note, pageHead, segmented, menu, modal, group, row, fmt, toast } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { PHASES, LINKS, CONDS, NEED, DOCS_AS_OF, condDefaults } from '../data/docs.js';
import { makeContext, loadContext, INIT } from '../docs/context.js';
import { maker, TEMPLATES } from '../docs/maker.js';
import { looksPrivate } from '../docs/render.js';
import { docsNote } from '../docs/uses-docs.js';

const STATUS = [['', '아직'], ['doing', '준비 중'], ['done', '끝'], ['skip', '필요 없음']];
const SHOW = [['all', '전부'], ['todo', '할 일'], ['need', '필요'], ['maybe', '확인'], ['done', '끝'], ['no', '해당 없음']];
let tab = 'check', show = 'all', query = ''; // check 목록 / find 찾기 / make 문서 만들기. 화면을 오가도 보던 자리 유지

export async function mount(root, ctx) {
  const { store } = ctx, fold = new Map(); let mine = false, c = null;
  await loadContext();
  const quiet = fn => { mine = true; try { fn(); } finally { mine = false; } };
  const ext = () => store.ext('docs', INIT), st = id => c.items[id]?.st || '';
  const put = (id, fn) => { quiet(() => store.setExt('docs', o => { fn(o.items[id] ||= {}); }, INIT)); c.items = ext().items; };
  /** 사용자가 손댄 상태를 자동 판정 위에 얹는다 */
  const eff = x => st(x.id) === 'skip' ? 'no' : x.state === 'no' && st(x.id) ? 'need' : x.state;
  const matches = x => { const e = eff(x), done = st(x.id) === 'done'; return { todo: e !== 'no' && !done, need: e === 'need', maybe: e === 'maybe' && !done, done, no: e === 'no', all: true }[show]; };
  const found = x => !query || [x.title, x.who, x.where, x.law, x.tip, ...x.need].join(' ').toLowerCase().includes(query.toLowerCase());
  const tally = xs => { const need = xs.filter(x => eff(x) === 'need' || (eff(x) === 'maybe' && st(x.id) === 'done')); return { all: need.length, done: need.filter(x => st(x.id) === 'done').length, maybe: xs.filter(x => eff(x) === 'maybe' && !st(x.id)).length }; };
  const nextDoc = () => c.docs.find(x => eff(x) === 'need' && st(x.id) !== 'done');
  const unknown = () => { const v = { ...condDefaults(), ...ext().cond }; return CONDS.filter(x => x.init === '' && x.k !== 'gas' && !v[x.k]).length; };

  const mk = maker({ store, quiet, getCtx: () => makeContext(store, true), onBack: () => go('check'), onPick: id => root.classList.toggle('wide', !!id) });
  const go = t => { tab = t; root.classList.remove('wide'); draw(); window.scrollTo(0, 0); };
  const make = id => { tab = 'make'; draw(); mk.open(id, true); window.scrollTo(0, 0); };
  const genName = x => TEMPLATES.find(t => t.id === x.gen)?.name || '초안';

  /* ---------- 첫 화면 ---------- */
  function check() {
    const t = tally(c.docs), next = nextDoc(), cur = next?.phase, u = unknown();
    return [pageHead('서류', t.done ? `필요한 서류 ${t.all}개 중 ${t.done}개 끝났어.` : `필요한 서류는 ${t.all}개야. 위에서부터 하나씩 해.`, h('div.row', btn('', () => go('find'), { icon: 'search', title: '서류 찾기' }), menu([btn('문서 만들기', () => go('make'), { icon: 'edit' }), btn('상태로 골라 보기', () => go('find'), { icon: 'eye' }), btn('목록 저장(CSV)', saveList, { icon: 'down' })]))),
      c.mode === 'self' && !c.pp.selfBuild.ok && !c.F && note('fail', selfNote()),
      hero(next),
      c.mode === 'self' && !c.pp.selfBuild.ok && c.F && note('info', selfNote()),
      group(null, [row({ title: '내 조건', sub: u ? `${u}가지 더 답하면 딱 필요한 서류만 남아` : '다 골랐어', icon: 'home', onclick: conditions }), row({ title: '문서 만들기', sub: '신고서 초안, 계약서, 현장 문서', icon: 'edit', onclick: () => go('make') })], `${c.pp.type} 기준이야. ${c.pp.reasons[0] || ''}${/[.!?]$/.test(c.pp.reasons[0] || '') ? '' : '.'}${c.F ? ' ' + docsNote(c.F) : ''}`),
      h('section.phases', h('h2', '전체 서류'), PHASES.map(p => phaseBox(p, cur)))];
  }
  const selfNote = () => c.pp.selfBuild.why + '. 그래서 시공사에 맡기는 기준으로 골랐어.';
  const fact = (k, v) => v && h('div', h('dt', k), h('dd', v));
  function hero(x) {
    if (!x) return h('section.now', h('h2', '필요한 서류를 다 끝냈어'), h('p', '확인할 서류가 남았는지 아래에서 한 번만 더 봐.'));
    const link = x.link[0], doing = st(x.id) === 'doing', done = btn('다 했어', () => setStatus(x, 'done'), { kind: link || x.gen ? '' : 'primary' });
    return h('section.now', { 'aria-live': 'polite' }, h('p.k', doing ? '지금 준비 중인 서류' : '지금 챙길 서류'), h('h2', x.title), h('p', x.tip || x.why),
      h('dl', fact('어디서', x.where), fact('비용', x.fee), fact('걸리는 시간', x.time)),
      h('div.row', link ? h('a.btn.primary', { href: LINKS[link][1], target: '_blank', rel: 'noopener noreferrer' }, `${LINKS[link][0]} 열기`) : x.gen && btn(`${genName(x)} 만들기`, () => make(x.gen), { kind: 'primary' }), done, btn('자세히', () => detail(x), { kind: 'ghost' })));
  }
  function phaseBox(p, cur) {
    const xs = c.docs.filter(x => x.phase === p.id && eff(x) !== 'no'), t = tally(xs), on = fold.get(p.id) ?? p.id === cur, all = t.all > 0 && t.done === t.all;
    return h('details.ph' + (all ? '.ok' : ''), { open: on, dataset: { p: p.id }, ontoggle: e => { if (e.target.open !== (fold.get(p.id) ?? p.id === cur)) fold.set(p.id, e.target.open); } },
      h('summary', h('span.r-t', h('b', p.name), h('small', p.desc)), h('span.cnt', t.all ? `${t.done}/${t.all}` : xs.length ? `확인 ${t.maybe}` : '없음'), icon('chev', 16)),
      h('ul', xs.map(item)));
  }
  /** 한 장: 동그라미 + 이름. 확인이 필요하거나 준비 중일 때만 한 마디 더 */
  function item(x) {
    const s = st(x.id), e = eff(x), sub = s === 'skip' ? '직접 필요 없음으로 표시' : s === 'doing' ? '준비 중' : e === 'maybe' && !s ? x.why : e === 'no' ? x.why : '';
    return h('li' + (s === 'done' ? '.done' : ''), h('label', h('input', { type: 'checkbox', id: 'ck-' + x.id, checked: s === 'done', 'aria-label': `${x.title} 끝냄`, onchange: ev => setStatus(x, ev.target.checked ? 'done' : '', 'ck-' + x.id) })),
      h('button', { type: 'button', id: 'doc-' + x.id, onclick: () => detail(x) }, h('span.r-t', h('b', x.title), sub && h('small', sub)), e === 'maybe' && !s && h('span.badge.info', '확인'), icon('chev', 16)));
  }
  function setStatus(x, v, focus) { put(x.id, o => { o.st = v; if (v === 'done' && !o.date) o.date = fmt.iso(new Date()); if (!v) delete o.date; }); draw(); if (focus) document.getElementById(focus)?.focus({ preventScroll: true }); if (v === 'done') toast(`${x.title} 끝`); }

  /* ---------- 한 장 자세히 ---------- */
  async function detail(x) {
    const it = c.items[x.id] || {}, got = new Set(it.need || []), s = h('div'), f = (k, v) => v && row({ title: k, value: v });
    const memo = field('메모', { value: it.memo || '', placeholder: '예: 휴대폰 사진첩, 서랍 2번 파일', hint: '주민등록번호는 적지 마', onchange: v => { if (looksPrivate(v)) { toast('주민등록번호는 저장하지 않아. 지웠어.', 'bad'); memo.input.value = ''; v = ''; } put(x.id, o => { o.memo = v; }); } });
    const date = field('발급·접수일', { type: 'date', value: it.date || '', onchange: v => put(x.id, o => { o.date = v; }) });
    const drawSt = () => s.replaceChildren(segmented(STATUS, st(x.id), v => { put(x.id, o => { o.st = v; if (v === 'done' && !o.date) o.date = fmt.iso(new Date()); if (!v) delete o.date; }); date.input.value = c.items[x.id]?.date || ''; drawSt(); s.querySelector('[aria-pressed=true]')?.focus(); }, '상태')); drawSt();
    const e = eff(x), body = h('div.d-sheet', x.tip && h('p.tip', x.tip), h('p.why', h('b', e === 'maybe' ? '확인이 필요해. ' : e === 'no' ? '지금은 필요 없어. ' : '필요한 까닭. '), x.why + '.'), s,
      x.link.length > 0 && h('div.row', x.link.map(k => h('a.btn', { href: LINKS[k][1], target: '_blank', rel: 'noopener noreferrer' }, `${LINKS[k][0]} 열기`))),
      group(null, [f('어디서', x.where), f('누가', x.who), f('비용', x.fee), f('걸리는 시간', x.time), f('한 번에', x.bundle), f('근거', x.law)].filter(Boolean)),
      x.need.length > 0 && group('준비물', x.need.map((n, i) => h('label.r', { htmlFor: 'nd-' + i }, h('input', { type: 'checkbox', id: 'nd-' + i, checked: got.has(n), onchange: ev => { const v = ev.target.checked; put(x.id, o => { const a = new Set(o.need || []); v ? a.add(n) : a.delete(n); o.need = [...a]; }); } }), h('span.r-t', n)))),
      h('div.two', date, memo),
      h('p.src', x.chk ? [`확인 ${DOCS_AS_OF}: ${x.chk}. `, h('a', { href: x.src, target: '_blank', rel: 'noopener noreferrer' }, '공식 자료'), '. 나머지는 기준값이라 접수 전에 담당 부서에 확인해.'] : '수수료와 기간은 기준값이야. 접수 전에 담당 부서에 확인해.'));
    const was = st(x.id), a = await modal({ title: x.title, body, actions: [x.gen && { label: `${genName(x)} 만들기`, value: 'make', kind: was === 'done' ? 'primary' : '' }, was !== 'done' && { label: '다 했어', value: 'done', kind: 'primary' }].filter(Boolean) });
    if (!root.isConnected) return; if (a === 'make') return make(x.gen);
    if (a === 'done') setStatus(x, 'done', 'doc-' + x.id); else { draw(); document.getElementById('doc-' + x.id)?.focus({ preventScroll: true }); }
  }
  async function conditions() {
    const v = { ...condDefaults(), ...ext().cond };
    await modal({ title: '내 조건', body: h('div.d-sheet', h('p.tip', '아는 것만 골라. 해당 없는 서류가 목록에서 빠져.'), h('div.two', CONDS.map(x => field(x.label, { options: x.options, value: v[x.k], onchange: q => quiet(() => store.setExt('docs', o => { o.cond[x.k] = q; }, INIT)) }))), h('p.src', '지목, 용도지역, 하수, 물은 땅 화면에서 가져와.')), actions: [{ label: '다 골랐어', value: null, kind: 'primary' }] });
    if (root.isConnected) { c = makeContext(store); draw(); }
  }

  /* ---------- 찾기 ---------- */
  const list = h('div'), seg = h('div'), search = h('input', { type: 'search', placeholder: '서류 이름, 떼는 곳, 준비물', 'aria-label': '서류 찾기', value: query, oninput: e => { query = e.target.value.trim(); drawFind(); } });
  function drawFind() {
    seg.replaceChildren(segmented(SHOW, show, v => { show = v; drawFind(); seg.querySelector('[aria-pressed=true]')?.focus(); }, '상태로 거르기'));
    const gs = PHASES.map(p => [p, c.docs.filter(x => x.phase === p.id && matches(x) && found(x))]).filter(g => g[1].length);
    list.replaceChildren(...(gs.length ? gs.map(([p, xs]) => h('section.group', h('h2', p.name), h('ul.ph', xs.map(item)))) : [h('p.empty', query ? `"${query}"에 맞는 서류가 없어.` : '여기에 해당하는 서류가 없어.')]));
  }
  const find = () => { drawFind(); return [h('div.back', btn('서류', () => go('check'), { icon: 'left', kind: 'ghost' })), h('h1', '서류 찾기'), h('div.finder', search, seg), list]; };

  function saveList() {
    const name = Object.fromEntries(PHASES.map(p => [p.id, p.name])), w = Object.fromEntries(STATUS);
    saveFile('집짓기_서류목록.csv', csv([['단계', '서류', '판정', '이유', '상태', '누가', '어디서', '수수료', '걸리는 시간', '준비물', '근거', '발급·접수일', '메모'], ...c.docs.map(x => [name[x.phase], x.title, NEED[eff(x)][1], x.why, w[st(x.id)], x.who, x.where, x.fee, x.time, x.need.join(', '), x.law, c.items[x.id]?.date || '', c.items[x.id]?.memo || ''])]), 'text/csv');
  }
  function draw() {
    if (tab === 'find' && root.contains(search)) return drawFind();
    if (tab === 'make') { mk.open(null); root.replaceChildren(mk.el); return; }
    root.replaceChildren(...(tab === 'find' ? find() : check()).filter(Boolean)); if (tab === 'find') search.focus({ preventScroll: true });
  }
  c = makeContext(store); draw();
  return store.subscribe(() => { if (mine) return; c = makeContext(store); if (tab === 'make') mk.refresh(); else if (!document.querySelector('dialog[open] .d-sheet')) draw(); });
}
