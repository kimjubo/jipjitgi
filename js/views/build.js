// 시공 매뉴얼 화면. 내용은 data/manual-a·b.js, 계산은 build/logic.js, 현장 모드는 build/field.js, 하자 도감은 build/defects-pane.js
import { h, icon, btn, badge, note, segmented, pageHead, fmt, toast, confirmBox, modal } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { STAGES, stageOf } from '../data/stages.js';
import { init, forSystem, progress, gate, mark, when, houseFacts, sheetsFor, stepItems, qtyText, search, inspRows, arr } from '../build/logic.js';
import { inspectRow, figure } from '../build/parts.js';
import { openField } from '../build/field.js';
import { defectsPane } from '../build/defects-pane.js';
import { clashFor, clashLeft, markClash } from '../build/clash.js';
import { clashPane, clashRow } from '../build/clash-pane.js';
import { upOrder } from '../data/second-floor.js';

const ORDER = STAGES.map(s => s.id), NAMES = Object.fromEntries(STAGES.map(s => [s.id, s.name]));
const load = async f => { try { return await f(); } catch (e) { console.warn('매뉴얼 자료', e); return null; } };
let keep = { tab: 'manual' }; // 다른 화면에 갔다 와도 보던 탭 유지

export async function mount(root, ctx) {
  const { store } = ctx;
  const [ma, mb, sa, sb, df, boqM, schM, drM] = await Promise.all([load(() => import('../data/manual-a.js')), load(() => import('../data/manual-b.js')), load(() => import('../data/manual-svg-a.js')), load(() => import('../data/manual-svg-b.js')),
    load(() => import('../data/defects.js')), load(() => import('../engine/boq.js')), load(() => import('../engine/schedule.js')), load(() => import('../drawings/index.js'))]);
  const raw = [...(ma?.default || []), ...(mb?.default || [])], SVG = { ...sa?.default, ...sb?.default };
  let mans = {}, boq = [], tasks = [], clashes = [], sheets = null, query = '', alive = true, showAll = false, open = new Set(), stage = '';
  const ext = () => store.ext('build', init()), save = fn => store.setExt('build', fn, init());

  function compute() {
    const p = store.project, d = store.derived; mans = {}; boq = []; tasks = []; clashes = []; sheets = null;
    const roofs = new Set(d.roofs.map(r => r.type)), onRoof = a => Array.isArray(a) ? a.filter(x => showAll || !x?.roof || !roofs.size || arr(x.roof).some(t => roofs.has(t))) : a; // 우리 집에 없는 지붕 모양의 순서와 검측은 뺀다
    for (const m of raw) { const w = onRoof(m.steps), q = onRoof(m.inspect), out = [...m.steps.filter(x => !w.includes(x)).map(x => x.title), ...m.inspect.filter(x => !q.includes(x)).map(x => x.q)], man = mans[m.stage] = forSystem({ ...m, steps: w, inspect: q }, p, d, showAll); man.hidden = [...man.hidden, ...out]; }
    if (!d.floors.some(f => f.rooms.length)) return;
    try { boq = boqM?.computeBOQ(p, d) || []; if (boqM?.applyPrices) boq = boqM.applyPrices(boq, p.ext.materials?.prices || {}); } catch (e) { console.warn('물량', e); }
    try { tasks = schM?.computeSchedule(p, d, { today: new Date() }) || []; } catch (e) { console.warn('공정', e); }
    try { clashes = clashFor(p, d, tasks); } catch (e) { console.warn('부딪힘', e); }
  }
  // 도면은 만드는 데 시간이 걸려 단추를 누를 때만 만든다
  const getSheets = () => { if (!sheets) try { sheets = drM?.allSheets(store.project, store.derived) || []; } catch (e) { console.warn('도면', e); sheets = []; } return sheets; };

  /* ---------- 뼈대 ---------- */
  const find = h('input', { type: 'search', placeholder: '낱말로 찾기 (예: 방습지, 겹침)', 'aria-label': '매뉴얼 전체 검색', oninput: () => { query = find.value; drawBody(); } });
  const tabs = h('div'), nav = h('nav.b-nav', { 'aria-label': '시공 단계' }), pick = h('select', { 'aria-label': '단계 고르기', onchange: () => go(pick.value) }), hop = h('div.b-hop'), body = h('div.b-body'), work = h('div.b-work', h('div.b-side', nav, hop), body);
  root.append(pageHead('시공 매뉴얼', '순서대로 따라 하고, 덮기 전에 검측표로 확인해.', btn('검측 결과 CSV', exportCsv, { icon: 'down' })), h('div.b-bar', tabs, h('div.b-find', icon('search', 18), find)), work);

  const drawTabs = () => tabs.replaceChildren(segmented([['manual', '단계별 매뉴얼'], ['clash', '공사끼리 부딪힘'], ['defects', '하자 도감']], keep.tab, v => { keep.tab = v; query = find.value = ''; draw(); }, '볼 내용'));
  function drawNav() {
    const e = ext(); work.classList.toggle('solo', keep.tab !== 'manual' || !!query.trim());
    const ps = ORDER.map(id => progress(mans[id], e));
    nav.replaceChildren(...ORDER.map((id, i) => h('button', { type: 'button', 'aria-current': id === stage ? 'step' : null, onclick: () => go(id) }, h('span.nm', NAMES[id]), h('span.pc' + (ps[i].fails.length ? '.bad' : ''), ps[i].fails.length ? `불합격 ${ps[i].fails.length}` : ps[i].pct === 100 ? icon('check', 16) : ps[i].pct + '%'), h('i', { style: { '--w': ps[i].pct + '%' } }))));
    pick.replaceChildren(...ORDER.map((id, i) => h('option', { value: id, selected: id === stage }, `${NAMES[id]} ${ps[i].fails.length ? `불합격 ${ps[i].fails.length}` : ps[i].pct + '%'}`)));
    const i = ORDER.indexOf(stage); hop.replaceChildren(btn('', () => go(ORDER[i - 1]), { icon: 'left', title: '앞 단계', disabled: i <= 0 }), pick, btn('', () => next(), { icon: 'right', title: '다음 단계', disabled: i >= ORDER.length - 1 }));
  }
  function drawBody() {
    drawNav();
    if (query.trim()) return body.replaceChildren(results());
    if (keep.tab === 'defects') return body.replaceChildren(defectsPane(df, { focus: keep.focus, toStage: id => { keep.tab = 'manual'; go(id); } }));
    if (keep.tab === 'clash') return body.replaceChildren(clashPane(clashes, { ext, started: !!store.project.meta.startDate, name: store.project.meta.name, onMark: onClash, onMemo: onClashMemo, toStage: go, toPlan: () => ctx.go('plan') }));
    body.replaceChildren(mans[stage] ? stageBody(mans[stage]) : h('div', h('h2', NAMES[stage]), note('info', '이 단계 매뉴얼을 못 불러왔어. 새로고침해 봐.')));
  }
  const draw = () => { drawTabs(); drawBody(); };

  /* ---------- 이동 ---------- */
  function go(id, key) {
    if (!id) return; stage = id; keep.tab = 'manual'; keep.focus = null; query = find.value = ''; open = new Set(key ? [key] : [firstOpen(id)]);
    save(o => { o.stage = id; }); draw();
    const el = key && [...body.querySelectorAll('[data-key]')].find(x => x.dataset.key === key), top = el || root; if (el?.tagName === 'DETAILS') el.open = true;
    top.scrollIntoView({ block: 'start' }); (el || body.querySelector('h2'))?.focus({ preventScroll: true });
  }
  const firstOpen = id => { const e = ext(); return mans[id]?.steps.find(s => !e.steps[s.key])?.key; };
  async function next() {
    const i = ORDER.indexOf(stage), bad = progress(mans[stage], ext()).criticalFails || [], to = ORDER[i + 1]; if (!to) return;
    if (bad?.length && !await confirmBox('불합격이 남았어', `${NAMES[stage]} 필수 검측 ${bad.length}개가 불합격이야: ${bad.map(q => q.q).join(', ')}. 덮으면 다시 뜯어야 해. 내용만 볼 거면 넘어가도 돼.`, '내용만 볼래')) return;
    if (alive) go(to);
  }

  /* ---------- 단계 본문 ---------- */
  function stageBody(m) {
    const e = ext(), p = progress(m, e), g = gate(ORDER, stage, mans, e), s = stageOf(stage), items = boq.filter(b => b.stage === stage), crossing = clashes.filter(c => c.stage === stage), clashOpts = { started: !!store.project.meta.startDate, onMark: onClash, onMemo: onClashMemo };
    const warn = [g.fails.length > 0 && note('fail', h('b', '멈춰. 앞 단계 불합격부터 고쳐.'), h('ul', g.fails.map(f => h('li', `${NAMES[f.stage]}: ${f.q.q} `, h('button.b-link', { type: 'button', onclick: () => go(f.stage, f.q.key) }, '보러 가기'))))),
      g.unchecked && note('warn', `${NAMES[g.unchecked.stage]} 필수 검측 ${g.unchecked.list.length}개를 아직 안 봤어. 덮기 전에 확인해. `, h('button.b-link', { type: 'button', onclick: () => go(g.unchecked.stage, g.unchecked.list[0].key) }, '보러 가기')),
      p.criticalFails.length > 0 && note('fail', h('b', `필수 검측 ${p.criticalFails.length}개 불합격.`), ' 고치고 다시 재기 전엔 다음 단계로 넘어가지 마.')].filter(Boolean);
    const start = btn(p.done ? '이어서 따라 하기' : '순서대로 따라 하기', () => field(m), { icon: 'right', kind: 'primary' });
    return h('div.b-stage',
      h('header.b-head', h('div', h('h2', { tabIndex: -1 }, s.name), h('p', m.summary)), start), warn,
      h('div.b-cols', h('div.b-main', stage === 'frame' && upFloor(),
        h('section', h('div.b-sech', h('h3', '순서'), h('span', `${p.done} / ${m.steps.length} 했어`)), m.steps.map(x => stepBox(x, items, e)),
          m.hidden.length > 0 && h('p.b-hid', showAll ? `우리 집에 없는 마감까지 보는 중 (${m.hidden.join(', ')}) ` : `우리 집에 없는 ${m.hidden.length}개는 뺐어: ${m.hidden.join(', ')} `, h('button.b-link', { type: 'button', onclick: () => { showAll = !showAll; compute(); drawBody(); } }, showAll ? '우리 집 것만' : '다 보기'))),
        crossing.length > 0 && h('section', h('div.b-sech', h('h3', '다른 공사와 부딪히는 자리'), h('span', `${crossing.length - clashLeft(crossing, e).length} / ${crossing.length} 확인`)), h('p.b-mute', '덮거나 주문하기 전에 두 업체를 같이 불러서 봐.'), crossing.map(c => clashRow(c, e, clashOpts))),
        h('section', h('div.b-sech', h('h3', '검측표'), h('span', `${p.checked} / ${m.inspect.length} 확인`)), h('p.b-mute', '필수가 하나라도 불합격이면 덮지 마. 사진은 현장 일지에.'), h('div.b-insp', m.inspect.map(q => inspectRow(q, e.insp[q.key], onMark, onMemo)))),
        m.safety.length > 0 && h('section', { dataset: { key: 'safety' }, tabIndex: -1 }, h('h3', '다치지 않기'), h('ul.b-list', m.safety.map(x => h('li', x)))),
        m.pro.length > 0 && h('section', h('h3', '자격자를 불러야 하는 일'), h('ul.b-list', m.pro.map(x => h('li', x)))),
        m.faq.length > 0 && h('section', h('h3', '자주 묻는 것'), m.faq.map((f, i) => h('details.b-faq', { dataset: { key: 'faq' + i }, tabIndex: -1 }, h('summary', f.q), h('p', f.a)))),
        m.sources.length > 0 && h('details.b-src', h('summary', '숫자의 근거'), h('ul', m.sources.map(x => typeof x === 'string' ? h('li', x) : h('li', `${x.what || ''}: ${x.basis || ''}. ${x.asOf ? x.asOf + ' 확인. ' : ''}${x.verified === false ? '원문 확인 필요. ' : ''}${x.note || ''} `, /^https?:/.test(x.url || '') && h('a', { href: x.url, target: '_blank', rel: 'noopener' }, '자료'))))),
        h('div.b-end', stage !== ORDER[ORDER.length - 1] && btn(`다음: ${NAMES[ORDER[ORDER.indexOf(stage) + 1]]}`, () => next(), { icon: 'right' }))),
      aside(m, items)));
  }
  /** 위층 짓는 순서. 1층집이면 접어 두고, 항목은 매뉴얼 단계로 이어진다 */
  function upFloor() {
    const fl = store.derived.floors.length, o = upOrder(store.project.house.system, fl), to = t => { if (!t || !mans[t[0]]) return null; const x = t[1] && mans[t[0]].steps.find(v => v.id?.endsWith('.' + t[1]) || v.id === t[1] || v.title.startsWith(t[1])); return t[1] && !x ? null : h('button.b-link', { type: 'button', onclick: () => go(t[0], x?.key) }, x ? `${NAMES[t[0]]}: ${x.title}` : `${NAMES[t[0]]} 단계로`); };
    return h('section', h('details.b-up', { open: fl > 1, dataset: { key: 'upfloor' }, tabIndex: -1 }, h('summary', o.title), fl < 2 && h('p.b-mute', '지금은 1층집이야. 위층은 평면 설계에서 올려. ', h('button.b-link', { type: 'button', onclick: () => ctx.go('plan') }, '평면 설계로')), h('ol', o.rows.map(r => h('li', h('b', r.t), h('span', r.x, ' ', to(r.to))))), o.more && h('p.b-mute', o.more)));
  }
  function stepBox(x, items, e) {
    const done = e.steps[x.key], mine = stepItems(x, items);
    return h('details.b-step' + (done ? '.done' : ''), { dataset: { key: x.key }, tabIndex: -1, open: open.has(x.key), ontoggle: ev => { ev.target.open ? open.add(x.key) : open.delete(x.key); } },
      h('summary', h('span', x.title), done && badge('ok', '했어')),
      h('div.b-stepin', h('p', x.how), specList(x), figure(SVG[x.svg]),
        mine.length > 0 && h('p.b-mine', h('b', '우리 집 자재 '), mine.map(i => `${i.name} ${qtyText(i)}`).join(', ')), hints(x),
        btn(done ? '아직 안 했어' : '했어', () => { toggle(x.key); }, { icon: done ? 'undo' : 'check' }), done && h('span.b-at', when(done))));
  }
  const specList = x => arr(x.spec).length > 0 && h('ul.b-spec', arr(x.spec).map(s => h('li', s)));
  const hints = x => h('dl.b-hints', [['tip', '요령'], ['mistake', '흔한 실수'], ['stop', '멈출 때']].filter(k => x[k[0]]).map(([k, l]) => h('div.' + k, h('dt', l), h('dd', x[k]))));
  function toggle(key) {
    let on; save(o => { on = !o.steps[key]; if (on) o.steps[key] = new Date().toISOString(); else delete o.steps[key]; });
    if (on) { open.delete(key); const n = firstOpen(stage); n && open.add(n); } drawKeep(key);
  }
  function onMark(key, r) { save(o => mark(o, key, r)); drawKeep(key, r); const q = mans[stage].inspect.find(q => q.key === key); if (q?.critical && ext().insp[key]?.r === 'fail') toast('필수 불합격. 고치기 전엔 덮지 마', 'bad'); }
  const onMemo = (key, v) => save(o => { (o.insp[key] ||= { r: '', memo: '', at: '', log: [] }).memo = v; });
  const onClash = (id, ok) => { save(o => markClash(o, id, ok)); drawKeep('clash/' + id, ok); };
  const onClashMemo = (id, v) => save(o => { const r = (o.clash ||= {})[id] ||= { ok: '', at: '', memo: '' }; r.memo = v; if (!r.ok && !v) delete o.clash[id]; });
  /** 다시 그려도 누른 자리와 초점을 지킨다 */
  function drawKeep(key, r) {
    const at = k => [...body.querySelectorAll('[data-key]')].find(x => x.dataset.key === k), y = at(key)?.getBoundingClientRect().top; drawBody(); const el = at(key); if (!el) return;
    if (y != null) scrollBy(0, el.getBoundingClientRect().top - y); (r ? el.querySelector(`[data-r=${r}]`) : el.querySelector('summary') || el)?.focus({ preventScroll: true });
  }

  /* ---------- 우리 집 숫자 ---------- */
  function aside(m, items) {
    const d = store.derived, has = d.floors.some(f => f.rooms.length), ts = tasks.filter(t => t.stage === stage), top = [...items].sort((a, b) => b.amount - a.amount).slice(0, 6);
    const from = ts.length && new Date(Math.min(...ts.map(t => +t.start))), to = ts.length && new Date(Math.max(...ts.map(t => +t.end))), hold = ts.filter(t => t.hold);
    return h('aside.b-aside', h('h3', '우리 집 숫자'), !has ? h('p', '방이 없어서 못 세. ', h('button.b-link', { type: 'button', onclick: () => ctx.go('plan') }, '평면부터 그려')) : [
      h('dl.b-facts', houseFacts(stage, store.project, d).map(([k, v, s]) => h('div', h('dt', k), h('dd', v, s && h('small', s))))),
      ts.length > 0 && h('div.b-blk', h('h4', '일정'), h('p', `${fmt.date(from)} ~ ${fmt.date(to)}`), !store.project.meta.startDate && h('small', '시작일을 안 정해서 오늘 기준'), hold.length > 0 && h('small', '검측 날: ' + hold.map(t => `${t.name} ${fmt.date(t.start)}`).join(', ')), btn('공정표', () => ctx.go('schedule'), { icon: 'cal' })),
      top.length > 0 && h('div.b-blk', h('h4', `자재 ${items.length}가지`), h('ul.b-boq', top.map(i => h('li', h('span', i.name), h('b', `${fmt.n(i.orderQty, 1)}${i.orderUnit}`)))), items.length > top.length && h('small', '돈이 큰 순서로 6개'), btn('자재 전체', () => ctx.go('materials'), { icon: 'cart' })),
      drM && h('div.b-blk', h('h4', '도면'), btn('이 단계 도면 보기', openSheets, { icon: 'sheet' }))],
      h('details.b-kit', { open: true, dataset: { key: 'tools' }, tabIndex: -1 }, h('summary', '도구와 사람'), h('dl.b-hints', h('div', h('dt', '기간'), h('dd', m.duration)), h('div', h('dt', '사람'), h('dd', m.crew)), h('div', h('dt', '돈'), h('dd', m.cost, money(items) && h('small', money(items))))), h('ul.b-tools', m.tools.map(t => h('li', h('b', t.name), t.use && ` ${t.use}`, t.rentOrBuy && h('small', t.rentOrBuy))))),
      m.materials.length > 0 && h('details.b-kit', h('summary', '챙길 자재'), h('p', m.materials.join(', '))));
  }
  const money = items => { const a = items.reduce((s, i) => s + (i.amount || 0), 0), l = items.reduce((s, i) => s + (i.laborAmount || 0), 0); return a + l > 0 && `우리 집 추정: 자재 ${fmt.man(a)}, 시공비 ${fmt.man(l)}. 부가세 별도`; };
  function openSheets() {
    const list = sheetsFor(stage, getSheets()); if (!list.length) return toast('이 단계 도면이 없어. 설계도면 화면에서 찾아봐');
    let cur = list[0]; const paper = h('div.b-paper'), shadow = paper.attachShadow({ mode: 'open' }), bar = h('div.b-shbar');
    const show = s => { cur = s; shadow.innerHTML = '<style>svg{display:block;width:100%;height:auto;background:#fff}</style>' + s.svg; // 도면 엔진이 이름을 esc()한 svg
      bar.replaceChildren(...list.map(x => h('button.b-chip', { type: 'button', 'aria-pressed': String(x === cur), onclick: () => show(x) }, `${x.no} ${x.title}`))); };
    show(cur); modal({ title: `${NAMES[stage]} 도면`, wide: true, body: h('div.v-build', bar, h('div.b-paperbox', paper)), actions: [{ label: '닫기', value: null }, { label: '도면 화면에서 크게', value: 'go', kind: 'primary' }] }).then(v => v && toDrawing(cur.id));
  }
  function toDrawing(id) { // 도면 화면이 다 뜬 다음 그 도면 단추를 누른다
    ctx.go('drawings'); let n = 0; const t = setInterval(() => { const b = [...document.querySelectorAll('.v-drawings .list button')].find(x => x.dataset.id === id); if (b) b.click(); if (b || ++n > 60) clearInterval(t); }, 100);
  }
  function field(m) {
    openField({ man: m, name: NAMES[stage], svg: SVG, items: boq.filter(b => b.stage === stage), ext, warn: gate(ORDER, stage, mans, ext()).fails.map(f => `${NAMES[f.stage]}: ${f.q.q}`),
      setStep: (k, on) => save(o => { if (on) o.steps[k] = new Date().toISOString(); else delete o.steps[k]; }), onMark: (k, r) => save(o => mark(o, k, r)), onMemo }).then(() => { if (alive) { open = new Set([firstOpen(stage)]); drawBody(); } });
  }

  /* ---------- 검색, 내보내기 ---------- */
  function results() {
    const r = search(query, mans, ORDER, df?.default, clashes), cut = r.slice(0, 60), up = /[2-5이삼사오윗위]\s*층/.test(query) && h('p', h('button.b-link', { type: 'button', onclick: () => go('frame', 'upfloor') }, `${upOrder(store.project.house.system, store.derived.floors.length).title} (골조)`));
    if (!r.length && up) return h('div.b-res', up); if (!r.length) return h('div.b-res', h('p', `"${query.trim()}" 못 찾았어. 낱말을 줄이거나 다른 이름으로 찾아봐.`));
    return h('div.b-res', up, h('p.b-mute', { role: 'status' }, `${r.length}개 찾음` + (r.length > 60 ? ', 앞 60개만 보여' : '')), h('ul', cut.map(x => h('li', h('button', { type: 'button', onclick: () => x.kind === '하자' ? (keep.tab = 'defects', keep.focus = x.key, query = find.value = '', draw(), root.querySelector('.b-defect[open]')?.scrollIntoView()) : go(x.stage, x.key) }, h('small', x.stage ? `${NAMES[x.stage]}, ${x.kind}` : '하자 도감'), h('b', x.title), x.text && h('span', x.text))))));
  }
  function exportCsv() { saveFile(`${store.project.meta.name}_검측결과_${fmt.iso(new Date())}.csv`.replace(/[\\/:*?"<>|]/g, '_'), csv(inspRows(ORDER, NAMES, mans, ext())), 'text/csv'); }

  compute(); stage = ORDER.includes(ext().stage) ? ext().stage : ORDER[0]; open.add(firstOpen(stage)); draw();
  const off = store.subscribe((_, why) => { if (typeof why === 'string' && why.startsWith('ext:')) return; compute(); draw(); });
  return () => { alive = false; off(); document.querySelector('.b-field')?.close(); };
}
