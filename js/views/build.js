// 짓는 법 화면: 단계 하나, 작업 하나에 집중한다. 내용은 data/manual-a·b.js, 계산은 build/logic.js, 현장 모드는 build/field.js, 하자 도감은 build/defects-pane.js
import { h, icon, btn, badge, note, group, row, pageHead, fmt, toast, confirmBox, modal } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { STAGES, stageOf } from '../data/stages.js';
import { init, forSystem, progress, gate, mark, when, houseFacts, sheetsFor, stepItems, qtyText, search, inspRows, arr } from '../build/logic.js';
import { inspectRow, figure } from '../build/parts.js';
import { openField } from '../build/field.js';
import { defectsPane } from '../build/defects-pane.js';
import { clashFor, clashLeft, markClash } from '../build/clash.js';
import { clashPane, clashRow } from '../build/clash-pane.js';
import { pages, innerHead, fold } from '../work/pages.js';
import { upOrder } from '../data/second-floor.js';

const ORDER = STAGES.map(s => s.id), NAMES = Object.fromEntries(STAGES.map(s => [s.id, s.name]));
const load = async f => { try { return await f(); } catch (e) { console.warn('매뉴얼 자료', e); return null; } };
export async function mount(root, ctx) {
  const { store } = ctx;
  const [ma, mb, sa, sb, df, boqM, schM, drM] = await Promise.all([load(() => import('../data/manual-a.js')), load(() => import('../data/manual-b.js')), load(() => import('../data/manual-svg-a.js')), load(() => import('../data/manual-svg-b.js')),
    load(() => import('../data/defects.js')), load(() => import('../engine/boq.js')), load(() => import('../engine/schedule.js')), load(() => import('../drawings/index.js'))]);
  const raw = [...(ma?.default || []), ...(mb?.default || [])], SVG = { ...sa?.default, ...sb?.default };
  let nav = null, mans = {}, boq = [], tasks = [], clashes = [], sheets = null, query = '', alive = true, showAll = false, open = new Set(), stage = '', at = null, after = null, focus = null;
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

  /* ---------- 이동 ---------- */
  const firstOpen = id => { const e = ext(); return mans[id]?.steps.find(s => !e.steps[s.key])?.key; };
  const say = (ps) => ps.fails.length ? `불합격 ${ps.fails.length}` : ps.pct === 100 ? '다 했어' : ps.pct + '%';
  /** 단계로 가기. key 는 작업, 검측, 'safety'·'tools'·'upfloor'·'faq0'·'clash/…' */
  function go(id, key) {
    if (!id) return; stage = id; focus = null; query = ''; const m = mans[id]; at = m?.steps.some(s => s.key === key) ? key : firstOpen(id) ?? null; save(o => { o.stage = id; });
    const q = m?.inspect.find(x => x.key === key); if (/^faq/.test(key)) open.add('faq'); if (key) open.add(/^clash/.test(key) ? 'clash' : key);
    after = () => { if (q) return inspect(key); const el = key && byKey(key); if (el?.tagName === 'DETAILS') el.open = true; if (el) el.scrollIntoView({ block: 'start' }); else scrollTo(0, 0); (el?.querySelector('summary') || el || root.querySelector('.b-card h2'))?.focus({ preventScroll: true }); };
    nav.cur === 'home' ? draw() : nav.to('home');
  }
  const byKey = k => [...root.querySelectorAll('[data-key]')].find(x => x.dataset.key === k);
  async function next() {
    const i = ORDER.indexOf(stage), bad = progress(mans[stage], ext()).criticalFails || [], to = ORDER[i + 1]; if (!to) return;
    if (bad?.length && !await confirmBox('불합격이 남았어', `${NAMES[stage]} 필수 검측 ${bad.length}개가 불합격이야: ${bad.map(q => q.q).join(', ')}. 덮으면 다시 뜯어야 해. 내용만 볼 거면 넘어가도 돼.`, '내용만 볼래')) return;
    if (alive) go(to);
  }
  function draw() {
    if (!alive) return; const head = (t, lead, ...a) => innerHead(nav, '짓는 법', t, lead, ...a);
    if (nav.cur === 'find') drawFind(head);
    else if (nav.cur === 'clash') root.replaceChildren(head('공사끼리 부딪힘', '업체마다 자기 일만 봐서, 두 공사가 만나는 자리는 아무도 안 봐. 날짜 전에 둘을 같이 불러.'), clashPane(clashes, { ext, started: !!store.project.meta.startDate, name: store.project.meta.name, onMark: onClash, onMemo: onClashMemo, toStage: go, toPlan: () => ctx.go('plan') }));
    else if (nav.cur === 'defects') { root.replaceChildren(head('하자 도감', '증상으로 찾아. 원인은 짐작이라 구조·전기·가스는 자격자가 봐야 해. 고치기 전에 날짜 나오게 사진부터 찍어.'), defectsPane(df, { focus, toStage: go })); if (focus) { focus = null; setTimeout(() => root.querySelector('.b-defect[open]')?.scrollIntoView()); } }
    else root.replaceChildren(...home());
    if (nav.cur === 'home' && after) { const f = after; after = null; setTimeout(() => alive && f()); }
  }

  /* ---------- 첫 화면 ---------- */
  function home() {
    const e = ext(), i = ORDER.indexOf(stage), m = mans[stage], ps = ORDER.map(id => progress(mans[id], e));
    const pick = h('select', { 'aria-label': '단계 고르기', onchange: () => go(pick.value) }, ORDER.map((id, k) => h('option', { value: id, selected: id === stage }, `${NAMES[id]} (${say(ps[k])})`)));
    const hop = h('div.b-hop', btn('', () => go(ORDER[i - 1]), { icon: 'left', title: '앞 단계', disabled: i <= 0 }), pick, btn('', () => next(), { icon: 'right', title: '다음 단계', disabled: i >= ORDER.length - 1 }));
    return [pageHead('짓는 법', null, btn('낱말로 찾기', () => nav.to('find'), { icon: 'search' }), btn('검측 결과 CSV', exportCsv, { icon: 'down' }), btn(showAll ? '우리 집 것만 보기' : '우리 집에 없는 것도 보기', () => { showAll = !showAll; compute(); draw(); }, { icon: 'eye' })), hop, ...(m ? stageBody(m, ps[i], e) : [note('info', '이 단계를 못 불러왔어. 새로고침해 봐.')]),
      group('찾아보기', [row({ icon: 'search', title: '낱말로 찾기', sub: '방습지, 겹침 같은 말로', onclick: () => nav.to('find') }), row({ icon: 'people', title: '공사끼리 부딪힘', sub: '두 업체를 같이 불러서 볼 자리', value: clashes.length ? `${clashLeft(clashes, e).length}곳 남음` : null, onclick: () => nav.to('clash') }), row({ icon: 'warn', title: '하자 도감', sub: '증상으로 원인과 고치는 법 찾기', onclick: () => nav.to('defects') })])];
  }
  const fd = (key, title, ...kids) => { const el = fold(open, key, title, ...kids); el.tabIndex = -1; return el; };
  const link = (t, f) => h('button.b-link', { type: 'button', onclick: f }, t), ul = a => h('ul.b-list', a.map(x => h('li', x)));
  function stageBody(m, p, e) {
    const g = gate(ORDER, stage, mans, e), items = boq.filter(b => b.stage === stage), crossing = clashes.filter(c => c.stage === stage), clashOpts = { started: !!store.project.meta.startDate, onMark: onClash, onMemo: onClashMemo }, last = stage === ORDER.at(-1);
    return [h('div.b-warns', g.fails.length > 0 && note('fail', h('b', '멈춰. 앞 단계 불합격부터 고쳐.'), h('ul', g.fails.map(f => h('li', `${NAMES[f.stage]}: ${f.q.q} `, link('보러 가기', () => go(f.stage, f.q.key)))))),
      g.unchecked && note('warn', `${NAMES[g.unchecked.stage]} 필수 검측 ${g.unchecked.list.length}개를 아직 안 봤어. 덮기 전에 확인해. `, link('보러 가기', () => go(g.unchecked.stage, g.unchecked.list[0].key))),
      p.criticalFails.length > 0 && note('fail', h('b', `필수 검측 ${p.criticalFails.length}개 불합격.`), ' 고치고 다시 재기 전엔 다음 단계로 넘어가지 마.')),
      card(m, p, items, e),
      m.safety.length > 0 && h('section.b-safe', { dataset: { key: 'safety' }, tabIndex: -1 }, h('h2', icon('warn', 22), '다치지 않기'), ul(m.safety)),
      m.inspect.length > 0 && group('덮기 전에 확인', m.inspect.map(q => { const r = e.insp[q.key]?.r; const el = row({ title: q.q, sub: q.critical ? '필수' : null, value: r === 'pass' ? '합격' : r === 'fail' ? null : '안 봤어', badge: r === 'fail' ? badge('fail', '불합격') : null, onclick: () => inspect(q.key) }); el.dataset.key = q.key; return el; }), `${m.inspect.length}개 중 ${p.checked}개 봤어. 필수가 하나라도 불합격이면 덮지 마. 사진은 현장 일지에.`),
      h('div.b-folds', stage === 'frame' && upFloor(), crossing.length > 0 && fd('clash', `다른 공사와 부딪히는 자리 ${crossing.length}곳${crossing.length - clashLeft(crossing, e).length ? `, ${crossing.length - clashLeft(crossing, e).length}곳 확인` : ''}`, h('p.b-mute', '덮거나 주문하기 전에 두 업체를 같이 불러서 봐.'), crossing.map(c => clashRow(c, e, clashOpts))),
        m.pro.length > 0 && fd('pro', `자격자를 불러야 하는 일 ${m.pro.length}가지`, ul(m.pro)), ourHouse(m, items), tools(m, items),
        m.faq.length > 0 && fd('faq', '자주 묻는 것', m.faq.map((f, i) => h('div.b-faq', { dataset: { key: 'faq' + i }, tabIndex: -1 }, h('h3', f.q), h('p', f.a)))),
        m.sources.length > 0 && fd('src', '숫자의 근거', h('ul.b-list.b-src', m.sources.map(x => typeof x === 'string' ? h('li', x) : h('li', `${x.what || ''}: ${x.basis || ''}. ${x.asOf ? x.asOf + ' 확인. ' : ''}${x.verified === false ? '원문 확인 필요. ' : ''}${x.note || ''} `, /^https?:/.test(x.url || '') && h('a', { href: x.url, target: '_blank', rel: 'noopener' }, '자료')))))),
      m.hidden.length > 0 && h('p.b-mute.b-hid', showAll ? `우리 집에 없는 것까지 보는 중(${m.hidden.join(', ')}). ` : `우리 집에 없는 ${m.hidden.length}개는 뺐어: ${m.hidden.join(', ')}. `, link(showAll ? '우리 집 것만' : '다 보기', () => { showAll = !showAll; compute(); draw(); })),
      !last && h('div.b-end', btn(`다음 단계: ${NAMES[ORDER[ORDER.indexOf(stage) + 1]]}`, () => next(), { icon: 'right' }))].filter(Boolean);
  }
  /** 지금 할 작업 하나 */
  function card(m, p, items, e) {
    const n = m.steps.length, big = h('div.b-big', btn('현장에서 크게 보기', () => field(m), { icon: 'eye', kind: 'ghost' })), i = m.steps.findIndex(s => s.key === at), x = m.steps[i];
    const all = fd('steps', `순서 ${n}개 모두 보기`, h('ol.b-steps', m.steps.map((s, k) => h('li', h('button' + (e.steps[s.key] ? '.done' : ''), { type: 'button', 'aria-current': s.key === at ? 'step' : null, onclick: () => show(s.key) }, h('span.n', e.steps[s.key] ? icon('check', 16) : k + 1), s.title)))));
    if (!x) return h('section.b-card', h('p.b-at', `순서 ${n}개 다 했어`), h('h2', { tabIndex: -1 }, p.fails.length ? '불합격부터 고쳐' : p.checked < m.inspect.length ? '이제 덮기 전에 확인해' : `${NAMES[stage]} 끝`), h('p', p.checked < m.inspect.length ? `확인할 것 ${m.inspect.length - p.checked}개가 남았어.` : m.summary),
      h('div.b-go', p.checked < m.inspect.length ? btn('확인 시작', () => inspect(m.inspect.find(q => !e.insp[q.key]?.r).key, true), { kind: 'primary' }) : stage !== ORDER.at(-1) && btn('다음 단계로', () => next(), { kind: 'primary' }), n > 0 && btn('다시 보기', () => show(m.steps[0].key), { kind: 'ghost' })), big, all);
    const done = e.steps[x.key], mine = stepItems(x, items);
    return h('section.b-card', { dataset: { key: x.key } }, i === 0 && !p.done && h('p.b-sum', m.summary), h('div.b-prog', { role: 'progressbar', 'aria-label': '이 단계 순서', 'aria-valuemin': 0, 'aria-valuemax': n, 'aria-valuenow': p.done }, h('i', { style: { width: p.done / n * 100 + '%' } })),
      h('p.b-at', `${n}개 중 ${i + 1}번째${done ? ` · ${when(done)}에 했어` : ''}`), h('h2', { tabIndex: -1 }, x.title), h('p.b-how', x.how), x.stop && note('fail', h('b', '이러면 멈춰. '), x.stop), figure(SVG[x.svg]),
      arr(x.spec).length > 0 && h('div.b-specs', h('h3', '꼭 맞출 숫자'), ul(arr(x.spec))), (x.mistake || x.tip) && h('dl.b-hints', x.mistake && h('div', h('dt', '흔한 실수'), h('dd', x.mistake)), x.tip && h('div', h('dt', '요령'), h('dd', x.tip))), mine.length > 0 && h('p.b-mine', h('b', '우리 집 자재 '), mine.map(i => `${i.name} ${qtyText(i)}`).join(', ')),
      h('div.b-go', done ? btn(i < n - 1 ? '다음' : '확인하러 가기', () => show(m.steps[i + 1]?.key ?? null), { kind: 'primary' }) : btn('했어, 다음', () => did(x.key), { icon: 'check', kind: 'primary' }), btn('이전', () => show(m.steps[i - 1].key), { disabled: i === 0 }), done ? btn('아직 안 했어', () => { save(o => { delete o.steps[x.key]; }); draw(); }, { kind: 'ghost' }) : i < n - 1 && btn('건너뛰기', () => show(m.steps[i + 1].key), { kind: 'ghost' })), big, all);
  }
  function show(key) { at = key; draw(); const c = root.querySelector('.b-card'); if (c.getBoundingClientRect().top < 60 || c.getBoundingClientRect().top > innerHeight / 2) c.scrollIntoView({ block: 'start' }); c.querySelector('h2').focus({ preventScroll: true }); }
  function did(key) {
    save(o => { o.steps[key] = new Date().toISOString(); }); const st = mans[stage].steps, e = ext(), i = st.findIndex(s => s.key === key);
    show((st.slice(i + 1).find(s => !e.steps[s.key]) || st.find(s => !e.steps[s.key]))?.key ?? null); // 뒤에 남은 것부터, 없으면 건너뛴 것
  }

  /* ---------- 검측 창 ---------- */
  async function inspect(key) {
    let m = mans[stage], k = key; if (!m) return; const body = h('div.v-build.b-inspect');
    while (k && alive) {
      const q = m.inspect.find(x => x.key === k), i = m.inspect.indexOf(q); if (!q) break;
      const paint = f => { const r = ext().insp[k]; body.replaceChildren(...[inspectRow(q, r, (key, v) => { body.querySelector('.memo')?.blur(); save(o => mark(o, key, v)); paint(v); }, onMemo), q.critical && r?.r === 'fail' && note('fail', h('b', '여기서 멈춰. '), '고치고 다시 재서 합격일 때 덮어. 감리자에게도 알려.')].filter(Boolean)); body.querySelector('.memo').addEventListener('input', e => onMemo(k, e.target.value.trim())); f && body.querySelector(`[data-r=${f}]`)?.focus(); };
      paint(); const more = i < m.inspect.length - 1, v = await modal({ title: `확인 ${i + 1}/${m.inspect.length}`, body, actions: more ? [{ label: '닫기', value: null }, { label: '다음 것', value: 'next', kind: 'primary' }] : [{ label: '닫기', value: null, kind: 'primary' }] });
      k = v === 'next' ? m.inspect[i + 1]?.key : null;
    }
    if (alive && nav.cur === 'home') { const y = scrollY; draw(); scrollTo(0, y); }
  }
  const onMemo = (key, v) => save(o => { (o.insp[key] ||= { r: '', memo: '', at: '', log: [] }).memo = v; });
  const onClash = (id, ok) => { save(o => markClash(o, id, ok)); drawKeep('clash/' + id, ok); };
  const onClashMemo = (id, v) => save(o => { const r = (o.clash ||= {})[id] ||= { ok: '', at: '', memo: '' }; r.memo = v; if (!r.ok && !v) delete o.clash[id]; });
  /** 다시 그려도 누른 자리와 초점을 지킨다 */
  function drawKeep(key, r) {
    const y = byKey(key)?.getBoundingClientRect().top; draw(); const el = byKey(key); if (!el) return;
    if (y != null) scrollBy(0, el.getBoundingClientRect().top - y); (el.querySelector(`[data-r=${r}]`) || el.querySelector('summary') || el).focus({ preventScroll: true });
  }

  /* ---------- 접어 둔 것 ---------- */
  /** 위층 짓는 순서. 항목은 해당 단계로 이어진다 */
  function upFloor() {
    const fl = store.derived.floors.length, o = upOrder(store.project.house.system, fl), to = t => { if (!t || !mans[t[0]]) return null; const x = t[1] && mans[t[0]].steps.find(v => v.id?.endsWith('.' + t[1]) || v.id === t[1] || v.title.startsWith(t[1])); return t[1] && !x ? null : h('button.b-link', { type: 'button', onclick: () => go(t[0], x?.key) }, x ? `${NAMES[t[0]]}: ${x.title}` : `${NAMES[t[0]]} 단계로`); };
    return fd('upfloor', o.title, fl < 2 && h('p.b-mute', '지금은 1층집이야. 위층은 평면에서 올려. ', h('button.b-link', { type: 'button', onclick: () => ctx.go('plan') }, '평면으로')), h('ol', o.rows.map(r => h('li', h('b', r.t), h('span', r.x, ' ', to(r.to))))), o.more && h('p.b-mute', o.more));
  }
  function ourHouse(m, items) {
    const d = store.derived, has = d.floors.some(f => f.rooms.length), ts = tasks.filter(t => t.stage === stage), top = [...items].sort((a, b) => b.amount - a.amount).slice(0, 6);
    if (!has) return fd('house', '우리 집 숫자', h('p', '방이 없어서 못 세. ', link('평면부터 그려', () => ctx.go('plan'))));
    const from = ts.length && new Date(Math.min(...ts.map(t => +t.start))), to = ts.length && new Date(Math.max(...ts.map(t => +t.end))), hold = ts.filter(t => t.hold), line = (k, v, s) => h('div', h('dt', k), h('dd', v, s && h('small', s)));
    return fd('house', '우리 집 숫자, 일정, 도면', h('dl.b-facts', houseFacts(stage, store.project, d).map(([k, v, s]) => line(k, v, s)),
      ts.length > 0 && line('일정', `${fmt.date(from)} ~ ${fmt.date(to)}`, store.project.meta.startDate ? null : '시작일을 안 정해서 오늘 기준'), hold.length > 0 && line('검측 날', hold.map(t => `${t.name} ${fmt.date(t.start)}`).join(', ')),
      top.map(i => line(i.name, `${fmt.n(i.orderQty, 1)}${i.orderUnit}`)), items.length > top.length && line('나머지 자재', `${items.length - top.length}가지 더`, '위는 돈이 큰 순서로 6개')),
      h('div.b-links', drM && btn('이 단계 도면', openSheets, { icon: 'sheet' }), btn('일정', () => ctx.go('schedule'), { icon: 'cal' }), btn('자재', () => ctx.go('materials'), { icon: 'cart' })));
  }
  const tools = (m, items) => fd('tools', '도구와 사람', h('dl.b-facts', h('div', h('dt', '기간'), h('dd', m.duration)), h('div', h('dt', '사람'), h('dd', m.crew)), h('div', h('dt', '돈'), h('dd', m.cost, money(items) && h('small', money(items)))), m.tools.map(t => h('div', h('dt', t.name), h('dd', t.use || '', t.rentOrBuy && h('small', t.rentOrBuy)))), m.materials.length > 0 && h('div', h('dt', '챙길 자재'), h('dd', m.materials.join(', ')))));
  const money = items => { const a = items.reduce((s, i) => s + (i.amount || 0), 0), l = items.reduce((s, i) => s + (i.laborAmount || 0), 0); return a + l > 0 && `우리 집 추정: 자재 ${fmt.man(a)}, 시공비 ${fmt.man(l)}. 부가세 별도`; };
  function openSheets() {
    const list = sheetsFor(stage, getSheets()); if (!list.length) return toast('이 단계 도면이 없어. 도면 화면에서 찾아봐');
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
      setStep: (k, on) => save(o => { if (on) o.steps[k] = new Date().toISOString(); else delete o.steps[k]; }), onMark: (k, r) => save(o => mark(o, k, r)), onMemo }).then(() => { if (alive) { at = firstOpen(stage) ?? null; draw(); } });
  }

  /* ---------- 찾기, 내보내기 ---------- */
  function drawFind(head) {
    const out = h('div'), run = () => out.replaceChildren(query.trim() ? results() : h('p.b-mute', '자재, 숫자, 하자 이름 아무거나 적어 봐.')), find = h('input', { type: 'search', value: query, placeholder: '방습지, 겹침, 누수', 'aria-label': '짓는 법 전체에서 찾기', oninput: () => { query = find.value; run(); } });
    root.replaceChildren(head('낱말로 찾기'), h('div.b-find', icon('search', 18), find), out); run(); setTimeout(() => find.focus({ preventScroll: true }));
  }
  function results() {
    const r = search(query, mans, ORDER, df?.default, clashes), cut = r.slice(0, 60), up = /[2-5이삼사오윗위]\s*층/.test(query) && row({ title: `${upOrder(store.project.house.system, store.derived.floors.length).title}`, sub: '골조', onclick: () => go('frame', 'upfloor') });
    if (!r.length && !up) return h('p', `"${query.trim()}" 못 찾았어. 낱말을 줄이거나 다른 이름으로 찾아봐.`);
    return h('div.b-res', h('p.b-mute', { role: 'status' }, `${r.length}개 찾음` + (r.length > 60 ? ', 앞 60개만 보여' : '')), h('div.rows', up, cut.map(x => row({ title: x.title, sub: [x.stage ? `${NAMES[x.stage]}, ${x.kind}` : '하자 도감', x.text].filter(Boolean).join(' · '), onclick: () => { if (x.kind !== '하자') return go(x.stage, x.key); focus = x.key; query = ''; nav.to('defects'); } }))));
  }
  function exportCsv() { saveFile(`${store.project.meta.name}_검측결과_${fmt.iso(new Date())}.csv`.replace(/[\\/:*?"<>|]/g, '_'), csv(inspRows(ORDER, NAMES, mans, ext())), 'text/csv'); }


  compute(); stage = ORDER.includes(ext().stage) ? ext().stage : ORDER[0]; at = firstOpen(stage) ?? null; nav = pages(['home', 'find', 'clash', 'defects'], draw); draw();
  const off = store.subscribe((_, why) => { if (typeof why === 'string' && why.startsWith('ext:')) return; compute(); draw(); });
  return () => { alive = false; off(); nav.stop(); document.querySelector('.b-field')?.close(); };
}
