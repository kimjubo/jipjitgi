// 서류 화면: 땅 사기 전~입주 체크리스트(자동 판정) + 문서 만들기
import { h, icon, btn, field, badge, note, pageHead, segmented, fmt, toast } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { PHASES, LINKS, CONDS, NEED, DOCS_AS_OF, condDefaults } from '../data/docs.js';
import { makeContext, loadContext, INIT } from '../docs/context.js';
import { maker, TEMPLATES } from '../docs/maker.js';
import { looksPrivate } from '../docs/render.js';
import { docsNote } from '../docs/uses-docs.js';

const STATUS = [['', '아직'], ['doing', '준비 중'], ['done', '끝'], ['skip', '필요 없음']];
const SHOW = [['todo', '할 일'], ['need', '필요'], ['maybe', '확인'], ['done', '끝'], ['no', '해당 없음'], ['all', '전부']];
let tab = 'check', phase = 'all', show = 'todo', query = ''; // 화면을 오가도 보던 자리 유지

export async function mount(root, ctx) {
  const { store } = ctx, open = new Set(); let mine = false, c = null, condOpen = false;
  await loadContext();
  const quiet = fn => { mine = true; try { fn(); } finally { mine = false; } };
  const ext = () => store.ext('docs', INIT), st = id => c.items[id]?.st || '';
  const put = (id, fn) => { quiet(() => store.setExt('docs', o => { fn(o.items[id] ||= {}); }, INIT)); c.items = ext().items; };
  /** 사용자가 손댄 상태를 자동 판정 위에 얹는다 */
  const eff = x => st(x.id) === 'skip' ? 'no' : x.state === 'no' && st(x.id) ? 'need' : x.state;
  const matches = x => { const e = eff(x), done = st(x.id) === 'done'; return { todo: e !== 'no' && !done, need: e === 'need', maybe: e === 'maybe' && !done, done, no: e === 'no', all: true }[show]; };
  const found = x => !query || [x.title, x.who, x.where, x.law, x.tip, ...x.need].join(' ').toLowerCase().includes(query.toLowerCase());
  const tally = xs => { const need = xs.filter(x => eff(x) === 'need' || (eff(x) === 'maybe' && st(x.id) === 'done')); return { all: need.length, done: need.filter(x => st(x.id) === 'done').length, maybe: xs.filter(x => eff(x) === 'maybe' && !st(x.id)).length }; };

  const tabs = h('div.tabs'), body = h('div.body');
  const mk = maker({ store, quiet, getCtx: () => makeContext(store, true) });
  root.append(pageHead('서류', null, btn('목록 저장(CSV)', saveList, { icon: 'down' })), tabs, body);

  /* ---------- 서류 체크 ---------- */
  const sum = h('div.sum'), cond = h('div.cond'), phases = h('nav.phases', { 'aria-label': '단계' }), bar = h('div.filters'), list = h('div.dlist');
  const search = h('input', { type: 'search', placeholder: '서류 찾기', 'aria-label': '서류 찾기', value: query, oninput: e => { query = e.target.value.trim(); drawList(); } });
  const check = h('div.check', sum, cond, h('div.cols', phases, h('div.main', bar, list)));

  function drawSum() {
    const t = tally(c.docs), pct = t.all ? Math.round(t.done / t.all * 100) : 0, next = c.docs.find(x => eff(x) === 'need' && st(x.id) !== 'done');
    sum.replaceChildren(h('div.path', h('strong', c.pp.type), h('span', c.pp.reasons[0] || '')),
      h('div.prog', h('div.track', { role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': '서류 진행률' }, h('i', { style: { width: pct + '%' } })), h('p', `필요한 서류 ${t.all}개 중 ${t.done}개 끝. 해당되는지 확인할 것 ${t.maybe}개.`)),
      next ? h('p.next', '다음 할 일: ', h('button.linkish', { type: 'button', onclick: () => jump(next.id) }, next.title)) : h('p.next', '필요한 서류를 다 끝냈어.'));
  }
  function drawCond() {
    const v = { ...condDefaults(), ...ext().cond }, unknown = CONDS.filter(x => x.init === '' && x.k !== 'gas' && !v[x.k]).length;
    const box = h('details', { open: condOpen, ontoggle: e => { condOpen = e.target.open; } }, h('summary', h('b', '내 조건'), h('span', unknown ? `${unknown}가지 고르면 "확인"이 줄어들어` : '다 골랐어')),
      h('div.cgrid', CONDS.map(x => field(x.label, { options: x.options, value: v[x.k], onchange: q => { quiet(() => store.setExt('docs', o => { o.cond[x.k] = q; }, INIT)); c = makeContext(store); drawSum(); drawPhases(); drawList(); const u = CONDS.filter(y => y.init === '' && y.k !== 'gas' && !(ext().cond[y.k])).length; box.querySelector('summary span').textContent = u ? `${u}가지 고르면 "확인"이 줄어들어` : '다 골랐어'; drawBlock(); } }))),
      h('p.mute', '지목, 용도지역, 하수, 물은 땅·법규 화면에서 자동으로 가져와.'));
    cond.replaceChildren(box, block); drawBlock();
  }
  const block = h('div');
  const drawBlock = () => block.replaceChildren(...(c.mode === 'self' && !c.pp.selfBuild.ok ? [note(c.F ? 'info' : 'fail', c.pp.selfBuild.why + '. 아래 목록은 시공사에 맡기는 기준으로 바꿨어.')] : []), ...(c.F ? [note('info', docsNote(c.F))] : []));
  function drawPhases() {
    const item = (id, name, t) => h('button', { type: 'button', 'aria-pressed': String(phase === id), onclick: () => { phase = id; drawPhases(); drawList(); } }, h('span', name), h('small', `${t.done}/${t.all}`));
    phases.replaceChildren(item('all', '전체', tally(c.docs)), ...PHASES.map(p => item(p.id, p.name, tally(c.docs.filter(x => x.phase === p.id)))));
  }
  function drawBar() { bar.replaceChildren(segmented(SHOW, show, v => { show = v; drawBar(); drawList(); }, '상태로 거르기'), search); }
  function drawList() {
    const groups = PHASES.filter(p => phase === 'all' || p.id === phase).map(p => [p, c.docs.filter(x => x.phase === p.id && matches(x) && found(x))]).filter(g => g[1].length);
    list.replaceChildren(...(groups.length ? groups.map(([p, xs]) => h('section', h('div.phead', h('h2', p.name), h('p', p.desc)), xs.map(row))) : [h('p.empty', query ? `"${query}"에 맞는 서류가 없어.` : show === 'todo' ? '이 단계는 다 끝났어.' : '여기에 해당하는 서류가 없어.')]));
  }
  /** 한 줄만 다시 그린다(다른 줄 입력을 건드리지 않게) */
  const redraw = x => { const old = document.getElementById('doc-' + x.id); old?.replaceWith(row(x)); drawSum(); drawPhases(); };
  function setStatus(x, v) { put(x.id, o => { o.st = v; if (v === 'done' && !o.date) o.date = fmt.iso(new Date()); if (v !== 'done' && !v) delete o.date; }); redraw(x); if (v === 'done') toast(`${x.title} 끝`); }
  function row(x) {
    const s = st(x.id), e = eff(x), on = open.has(x.id), it = c.items[x.id] || {}, [kind, word] = NEED[e], doing = s === 'doing';
    const head = h('div.dhead', h('label.tick', h('input', { type: 'checkbox', checked: s === 'done', 'aria-label': `${x.title} 끝냄`, onchange: ev => setStatus(x, ev.target.checked ? 'done' : '') })),
      h('button.dname', { type: 'button', 'aria-expanded': String(on), onclick: () => { on ? open.delete(x.id) : open.add(x.id); redraw(x); document.querySelector(`#doc-${x.id} .dname`)?.focus({ preventScroll: true }); } },
        h('b', x.title), h('span.why', s === 'skip' ? '직접 필요 없음으로 표시' : x.why), h('span.time', x.time), s === 'done' ? badge('ok', '끝') : doing ? badge('info', '준비 중') : kind ? badge(kind, word) : h('span.badge.none', word), icon('right', 18)));
    return h('article.doc' + (s === 'done' ? '.done' : '') + (on ? '.on' : ''), { id: 'doc-' + x.id }, head, on && detail(x, it, s));
  }
  function detail(x, it, s) {
    const got = new Set(it.need || []), fact = (k, v) => v && [h('dt', k), h('dd', v)];
    const memo = field('파일·준비 메모', { value: it.memo || '', placeholder: '예: 휴대폰 사진첩, 서랍 2번 파일', hint: '주민등록번호는 적지 마', onchange: v => { if (looksPrivate(v)) { toast('주민등록번호는 저장하지 않아. 지웠어.', 'bad'); memo.input.value = ''; v = ''; } put(x.id, o => { o.memo = v; }); } });
    return h('div.dbody', x.tip && h('p.tip', x.tip),
      h('div.dcols', h('dl', fact('누가', x.who), fact('어디서', x.where), fact('수수료', x.fee), fact('걸리는 시간', x.time), fact('근거', x.law), fact('한 번에', x.bundle)),
        h('div', h('h3', '준비물'), h('div.needs', x.need.map(n => field(n, { type: 'checkbox', value: got.has(n), onchange: v => { put(x.id, o => { const a = new Set(o.need || []); v ? a.add(n) : a.delete(n); o.need = [...a]; }); } }))))),
      h('div.dset', field('상태', { options: STATUS, value: s, onchange: v => setStatus(x, v) }), field('발급·접수일', { type: 'date', value: it.date || '', onchange: v => put(x.id, o => { o.date = v; }) }), memo),
      h('div.row', x.gen && btn(`${TEMPLATES.find(t => t.id === x.gen)?.name || '초안'} 만들기`, () => { tab = 'make'; mk.open(x.gen); drawTab(); window.scrollTo(0, 0); }, { icon: 'edit', kind: 'primary' }), x.link.map(k => h('a.btn', { href: LINKS[k][1], target: '_blank', rel: 'noopener noreferrer' }, LINKS[k][0]))),
      h('p.src', x.chk ? [`확인 ${DOCS_AS_OF}: ${x.chk}. `, h('a', { href: x.src, target: '_blank', rel: 'noopener noreferrer' }, '공식 자료'), '. 나머지는 기준값이라 접수 전에 담당 부서에 확인해.'] : '수수료와 기간은 기준값이야. 접수 전에 담당 부서에 확인해.'));
  }
  function jump(id) { const x = c.docs.find(q => q.id === id); phase = 'all'; query = ''; search.value = ''; if (!matches(x)) show = 'all'; open.add(id); drawPhases(); drawBar(); drawList(); document.getElementById('doc-' + id)?.scrollIntoView({ block: 'start' }); }
  function saveList() {
    const name = Object.fromEntries(PHASES.map(p => [p.id, p.name])), w = Object.fromEntries(STATUS);
    saveFile('집짓기_서류목록.csv', csv([['단계', '서류', '판정', '이유', '상태', '누가', '어디서', '수수료', '걸리는 시간', '준비물', '근거', '발급·접수일', '메모'], ...c.docs.map(x => [name[x.phase], x.title, NEED[eff(x)][1], x.why, w[st(x.id)], x.who, x.where, x.fee, x.time, x.need.join(', '), x.law, c.items[x.id]?.date || '', c.items[x.id]?.memo || ''])]), 'text/csv');
  }

  /* ---------- 탭 ---------- */
  const make = h('div', note('info', '새 집의 설계도서는 원칙적으로 건축사가 작성해. 여기 문서는 건축사에게 넘기거나 세움터에 옮겨 적을 초안이야.'), mk.el);
  function drawTab() { tabs.replaceChildren(segmented([['check', '서류 체크'], ['make', '문서 만들기']], tab, v => { tab = v; if (v === 'make') mk.refresh(); else { c = makeContext(store); drawCheck(); } drawTab(); }, '화면 고르기')); body.replaceChildren(tab === 'check' ? check : make); }
  function drawCheck() { drawSum(); drawCond(); drawPhases(); drawBar(); drawList(); }
  c = makeContext(store); drawCheck(); drawTab();
  return store.subscribe(() => { if (mine) return; c = makeContext(store); const a = document.activeElement; if (tab === 'make') mk.refresh(); else if (!(check.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) drawCheck(); });
}
