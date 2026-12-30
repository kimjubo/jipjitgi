// 집짓기 이야기책 화면: 왼쪽에서 고르고 고치고, 오른쪽에서 한 쪽씩 미리 본다
import { h, icon, btn, field, note, toast, fmt } from '../core/ui.js';
import { saveFile } from '../core/files.js';
import * as photos from '../core/photos.js';
import { stageOf } from '../data/stages.js';
import { inspKey } from '../build/logic.js';
import { fill } from './parts.js';
import { dayLabel } from './calc.js';
import { gather, bind, paginate, storyInit, defaultTitle } from './story.js';
import { pageSVG, coverArt, measurer, storyPDF } from './story-pages.js';
const GUIDE = [['공사하는 날마다 한 줄', '"기초 콘크리트를 부었다. 레미콘 4대." 이 정도면 충분해.'], ['하루 한 장, 같은 자리에서', '마당 끝 한곳을 정해 매일 찍어. 나중에 집이 자라는 게 보여.'], ['덮기 전 사진', '철근, 배관, 전선. 책에도 들어가고 하자 났을 때도 써.'], ['그날 든 생각', '걱정한 것, 웃긴 일. 몇 년 뒤엔 이게 제일 재밌어.']];
let at = 0; // 다른 탭에 갔다 와도 보던 쪽

export function story(L) {
  const el = h('div.story', h('p.loading', '기록을 모으는 중')), { store } = L, S = () => store.ext('story', storyInit()), set = fn => store.setExt('story', fn, storyInit());
  let entries = [], gone = 0, pages = [], book = null, cover = null, measure, busy = null;
  const paper = h('div.sheet', { role: 'img' }), pos = h('span.pos', { 'aria-live': 'polite' }), prev = btn('', () => turn(-1), { icon: 'left', title: '앞 쪽' }), next = btn('', () => turn(1), { icon: 'right', title: '다음 쪽' }), jump = h('select', { 'aria-label': '장으로 가기', onchange: () => { at = +jump.value; show(); } }), gaps = h('p.mute');
  const save = btn('PDF로 저장', () => busy ? busy.abort() : make(), { icon: 'down', kind: 'primary' }), say = h('span.mute', { role: 'status' }), list = h('div.pick'), shadow = paper.attachShadow({ mode: 'open' });

  async function start() {
    const p = store.project, d = store.derived, log = L.log, ms = await Promise.all(['a', 'b'].map(k => import(`../data/manual-${k}.js`).then(m => m.default).catch(() => []))), questions = {};
    for (const m of ms.flat()) for (const q of m.inspect || []) questions[inspKey(m.stage, q)] = { q: q.q, stage: m.stage };
    const have = await photos.list().then(l => new Set(l.map(x => x.id))).catch(() => null), began = !!p.meta.startDate, ts = began ? L.tasks() : []; // 시작일이 없으면 공정표 날짜는 오늘 기준이라 못 믿는다
    const stageOn = iso => { const D = fmt.parse(iso); return ts.find(t => t.start <= D && t.end >= D && t.critical)?.stage || ts.find(t => t.start <= D && t.end >= D)?.stage || ''; };
    ({ entries, gone } = gather({ log, insp: p.ext.build?.insp || {}, questions, system: L.system, stageOn, have }));
    measure = await measurer(JSON.stringify([entries.map(e => [e.work, e.trouble, e.tasks, e.photos.map(x => x.cap), e.insp]), S(), p.meta, d.floors.map(f => f.name)]) + '숫자로보는우리집머리말표지');
    cover = await coverArt(p, d); if (!el.isConnected) return; draw(); 
  }
  const title = s => s.title.trim() || defaultTitle(store.project.meta.name);
  const src = id => id === '3d' ? cover : url.get(id), url = new Map();
  function layout() {
    const s = S(), p = store.project; book = bind(entries, s, store.derived); const ok = s.cover && entries.some(e => e.photos.some(x => x.id === s.cover));
    pages = paginate(book, { title: title(s), author: s.author.trim(), intro: s.intro, address: p.meta.address, coverId: ok ? s.cover : '3d' }, measure); at = Math.max(0, Math.min(at, pages.length - 1));
    const firsts = pages.filter((x, i) => !i || x.title !== pages[i - 1].title); fill(jump, ...firsts.map(x => h('option', { value: x.no - 1 }, `${x.title} (${x.no}쪽)`))); gaps.textContent = book.gaps.length ? `기록 없는 단계: ${book.gaps.join(', ')}. 사진 한 장만 있어도 장이 생겨.` : '';
  }
  async function show() {
    const pg = pages[at], need = pg.items.filter(i => i.t === 'img' && i.id !== '3d' && !url.has(i.id)).map(i => i.id);
    pos.textContent = `${at + 1} / ${pages.length}쪽`; prev.disabled = at === 0; next.disabled = at === pages.length - 1; paper.setAttribute('aria-label', `${at + 1}쪽, ${pg.title}`);
    const cur = pages.findLastIndex((x, i) => i <= at && (!i || x.title !== pages[i - 1].title)); jump.value = String(cur);
    const put = () => { shadow.innerHTML = '<style>svg{display:block;width:100%;height:auto}</style>' + pageSVG(pg, src); }; put(); // 글은 pageSVG가 전부 esc()
    if (need.length) { await Promise.all(need.map(async id => url.set(id, await photos.fullUrl(id)))); if (pages[at] === pg) put(); }
  }
  const turn = n => { at = Math.max(0, Math.min(pages.length - 1, at + n)); show(); }, redo = () => { layout(); show(); };

  function draw() {
    const s = S(), edit = (label, key, o = {}) => L.auto.live(field(label, { value: s[key], ...o }), v => { set(x => { x[key] = v; }); redo(); }), all = entries.flatMap(e => e.photos), t = (label, key) => field(label, { type: 'checkbox', value: s[key], onchange: v => { set(x => { x[key] = v; }); redo(); drawPick(); } });
    layout(); drawPick();
    fill(el, h('div.make', h('div.lead', h('h2', '집짓기 이야기책'), h('p.mute', '일지, 사진, 검측 기록이 날짜 순서대로 한 권이 돼. 새로 쓴 기록은 저절로 들어가.')),
        !entries.length && h('div.guide', h('h3', '아직 기록이 없어. 이것만 적으면 돼'), h('ul', GUIDE.map(([a, b]) => h('li', h('b', a), h('span', b)))), btn('오늘 일지 쓰기', () => L.tab('day'), { icon: 'edit', kind: 'primary' })),
        gone > 0 && note('warn', `이 기기에 없는 사진 ${gone}장은 빠졌어. 사진 보관에서 백업을 되살리면 들어가. `, h('button.lnk', { type: 'button', onclick: () => L.tab('store') }, '사진 보관 보기')),
        h('div.form', edit('책 제목', 'title', { placeholder: defaultTitle(store.project.meta.name), maxLength: 60 }), edit('지은이', 'author', { placeholder: '표지에 넣을 이름', maxLength: 40 }),
          all.length > 0 && field('표지 그림', { value: s.cover, options: [['', '우리 집 그림'], ...entries.flatMap(e => e.photos.map((x, i) => [x.id, `${dayLabel(e.date)} ${x.cap || `사진 ${i + 1}`}`.slice(0, 40)]))], onchange: v => { set(x => { x.cover = v; }); at = 0; redo(); } })),
        edit('머리말', 'intro', { type: 'textarea', rows: 4, placeholder: '왜 이 집을 짓게 됐는지, 누구와 살 집인지', maxLength: 3000 }),
        entries.length > 0 && h('div.toggles', t('막힌 일도 넣기', 'trouble'), t('검측 기록도 넣기', 'insp')), list),
      h('div.look', h('div.go', save, say), paper, h('div.pager', prev, pos, next, jump), gaps)); show();
  }

  /* 넣을 날과 사진 */
  function drawPick() {
    if (!entries.length) return fill(list); const s = S(), days = [...new Map(entries.map(e => [e.key, e])).values()], groups = [...new Set(days.map(e => e.stage))], used = days.filter(e => !s.offDays[e.key]).length;
    const flip = (id, was) => { set(x => { if (was) x.offPhotos[id] = 1; else delete x.offPhotos[id]; }); redo(); drawKeep(`[data-p="${id}"]`); };
    const all = on => { set(x => { x.offDays = on ? {} : Object.fromEntries(days.map(e => [e.key, 1])); if (on) x.offPhotos = {}; }); redo(); drawPick(); };
    fill(list, h('div.pickhead', h('h3', `넣을 날 ${used} / ${days.length}일`), h('button.lnk', { type: 'button', onclick: () => all(true) }, '전부 넣기'), h('button.lnk', { type: 'button', onclick: () => all(false) }, '전부 빼기')),
      groups.map(g => { const ds = days.filter(e => e.stage === g); return h('details', { open: groups.length < 4 || opened.has(g), ontoggle: ev => { ev.target.open ? opened.add(g) : opened.delete(g); } }, h('summary', `${stageOf(g).name} ${ds.filter(e => !s.offDays[e.key]).length}/${ds.length}일`), h('ul', ds.map(e => day(e, s, flip)))); }));
  }
  const opened = new Set(), drawKeep = q => { drawPick(); list.querySelector(q)?.focus({ preventScroll: true }); };
  function day(e, s, flip) {
    const on = !s.offDays[e.key], text = e.work || e.tasks.join(', ') || e.trouble || (e.photos.length ? '사진만 있음' : '검측 기록');
    return h('li' + (on ? '' : '.off'), h('label', h('input', { type: 'checkbox', checked: on, dataset: { d: e.key }, onchange: ev => { const v = ev.target.checked; set(x => { if (v) delete x.offDays[e.key]; else x.offDays[e.key] = 1; }); redo(); drawKeep(`[data-d="${e.key}"]`); } }), h('span', h('b', `${e.date.slice(0, 4)}. ${dayLabel(e.date)}`), h('small', text))),
      h('button.lnk', { type: 'button', onclick: () => { L.auto.flush(); L.ui.date = e.date; L.ui.month = e.date.slice(0, 7); L.tab('day'); } }, '고치기'),
      on && e.photos.length > 0 && h('div.pics', e.photos.map((p, i) => { const yes = !s.offPhotos[p.id], b = h('button', { type: 'button', dataset: { p: p.id }, 'aria-pressed': String(yes), 'aria-label': `${dayLabel(e.date)} ${p.cap || `사진 ${i + 1}`} 책에 넣기`, onclick: () => flip(p.id, yes) }, h('span.ck', yes && icon('check', 14)));
        photos.thumbUrl(p.id).then(u => u && b.prepend(h('img', { src: u, alt: '', decoding: 'async' }))); return b; })));
  }

  async function make() {
    L.auto.flush(); busy = new AbortController(); const label = save.lastChild; label.textContent = '그만하기';
    try { const s = S(), r = await storyPDF(pages, cover, { title: title(s), signal: busy.signal, onProgress: m => { if (!el.isConnected) busy?.abort(); say.textContent = m; } });
      await saveFile(`${title(s)}.pdf`, r.blob, 'application/pdf'); if (r.failed.length || r.missing) toast(`${r.failed.length ? `${r.failed.length}쪽을 못 만들었어. ` : ''}${r.missing ? `사진 ${r.missing}장이 빠졌어` : ''}`, 'bad'); }
    catch (e) { if (e.name !== 'AbortError') { console.warn(e); toast('책을 못 만들었어. 사진을 줄여서 다시 해 봐', 'bad'); } }
    busy = null; label.textContent = 'PDF로 저장'; say.textContent = '';
  }
  start().catch(e => { console.warn('이야기책', e); fill(el, note('fail', '기록을 못 모았어. 새로고침하고 다시 열어 봐.')); }); return el;
}
