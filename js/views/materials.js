// 자재: 장보기 목록. 먼저 주문할 것 → 묶음별 전체. 단가·상태·산 값은 줄을 눌러 여는 창에서 고친다.
import { h, icon, btn, field, modal, toast, segmented, pageHead, fmt, confirmBox, group, row, more } from '../core/ui.js';
import { saveFile, csv, copy } from '../core/files.js';
import { computeBOQ, applyPrices, PRICE_NOTES, PRICE_AS_OF } from '../engine/boq.js';
import { STAGES, stageOf } from '../data/stages.js';
import { GUIDE } from '../materials/guide.js';
import { pages, innerHead, checkRow } from '../work/pages.js';

// 매번 새 객체로: store.setExt 는 저장칸이 비어 있으면 넘긴 기본값을 그대로 고쳐 쓴다
const init = () => ({ prices: {}, status: {}, paid: {} });
const STATUS = [['need', '필요'], ['quote', '견적'], ['order', '주문'], ['in', '입고']], stName = s => STATUS.find(x => x[0] === s)?.[1] || '필요', BOUGHT = ['order', 'in'];
const digits = v => { const s = String(v).replace(/[^\d.]/g, ''); return s === '' ? null : Math.round(+s) || 0; };
const SOON = 14; // 앞으로 며칠 안에 주문할 것까지 '지금'으로 치나

export function mount(root, ctx) {
  const { store } = ctx;
  let view = 'stage', query = '', filter = 'all', items = [], due = new Map(), mine = false, alive = true, sched = null, picking = false, nav = null;
  const open = new Set(), sel = new Set(), just = new Set(), before = new Map(); // just=방금 체크한 것(바로 사라지지 않게), before=체크하기 전 상태(되돌리기)
  const ext = () => store.ext('materials', init());
  const save = fn => { mine = true; try { store.setExt('materials', fn, init()); } finally { mine = false; } recalc(); };
  const hero = h('section.m-hero'), now = h('div.m-now'), tools = h('div.m-tools'), list = h('div.m-list'), bar = h('div.m-selbar', { hidden: true });

  function recalc() { const e = ext(); items = applyPrices(computeBOQ(store.project, store.derived), e.prices).map(i => ({ ...i, status: e.status[i.id] || 'need', paid: e.paid[i.id] })); plan(); }
  /** 공정표가 있으면 작업 시작일에서 납기를 거꾸로 빼 주문일을 구한다 */
  function plan() {
    due = new Map(); if (!sched) return;
    try { const tasks = sched.computeSchedule(store.project, store.derived); sched.orderPlan(tasks, items).forEach(g => g.items.forEach(i => due.set(i.id, { order: g.order, need: g.need, task: g.taskName }))); } catch (e) { console.warn('주문일 계산 실패', e); }
  }
  const find = id => items.find(i => i.id === id), sumOf = l => l.reduce((s, i) => s + i.amount, 0), real = () => !!store.project.meta.startDate, md = d => `${d.getMonth() + 1}.${d.getDate()}`;
  const qty = i => `${fmt.n(i.orderQty)}${i.orderUnit}`;

  /* ---------- 맨 위: 앞으로 살 돈, 먼저 주문할 것 ---------- */
  function drawTop() {
    const bought = items.filter(i => i.paid != null), spent = bought.reduce((s, i) => s + i.paid, 0), left = sumOf(items.filter(i => i.paid == null)), diff = spent - sumOf(bought), got = items.filter(i => BOUGHT.includes(i.status)).length;
    hero.replaceChildren(h('p', '앞으로 살 자재'), h('strong', fmt.man(left)), h('p.m-sub', got ? `${items.length}개 중 ${got}개 주문했어. ` : `모두 ${items.length}개. `, '단가는 추정값이고 부가세는 따로야.'),
      bought.length ? h('p.m-sub', `산 것 ${bought.length}개에 ${fmt.man(spent)}. ${diff === 0 ? '예상과 같아.' : diff > 0 ? `예상보다 ${fmt.man(diff)} 더 썼어.` : `예상보다 ${fmt.man(-diff)} 아꼈어.`} 다 사면 ${fmt.man(spent + left)}.`) : '');
    const today = new Date(); today.setHours(0, 0, 0, 0); const edge = +today + SOON * 864e5;
    const wait = items.filter(i => due.has(i.id) && (!BOUGHT.includes(i.status) || just.has(i.id))).sort((a, b) => due.get(a.id).order - due.get(b.id).order || b.amount - a.amount);
    const urgent = real() ? wait.filter(i => +due.get(i.id).order <= edge) : [], first = urgent.length ? urgent : wait.slice(0, 5), late = urgent.filter(i => due.get(i.id).order < today && !BOUGHT.includes(i.status)).length, shown = first.slice(0, open.has('now') ? 999 : 5);
    if (!first.length) { now.replaceChildren(); return; }
    now.replaceChildren(group(urgent.length ? '지금 주문할 것' : '먼저 주문할 것', [...shown.map(i => line(i, real() ? `${md(due.get(i.id).order)}까지` : '')), first.length > shown.length && h('button.r.m-moreline', { type: 'button', onclick: () => { open.add('now'); drawTop(); } }, `${first.length - shown.length}개 더`)].filter(Boolean),
      real() ? (late ? `${late}개는 주문할 날이 지났어. 급한 것부터 전화해.` : '쓰는 날에서 오는 날과 여유 3일을 뺀 날짜야.') : ['시작일을 정하면 언제까지 주문할지 나와. ', h('a', { href: '#schedule' }, '일정에서 정하기')]), btn('주문 문자 만들기', () => orderText(first, urgent.length ? '지금 주문할 자재' : '먼저 주문할 자재'), { kind: 'primary' }));
  }

  /* ---------- 한 줄 ---------- */
  function line(i, when = '') {
    const state = { quote: '견적 받는 중', order: '주문함', in: '들어옴' }[i.status], sub = [when, state, qty(i), i.spec].filter(Boolean).join(' · '), value = i.paid != null ? fmt.won(i.paid) : fmt.won(i.amount);
    if (picking) return checkRow({ title: i.name, sub, value, checked: sel.has(i.id), label: `${i.name} 고르기`, key: i.id, cls: '.pick', oncheck: on => { on ? sel.add(i.id) : sel.delete(i.id); drawBar(); }, onclick: e => e.currentTarget.parentNode.querySelector('input').click() });
    return checkRow({ title: i.name, sub, value, checked: BOUGHT.includes(i.status), label: `${i.name} 주문함`, key: i.id, oncheck: on => check(i, on), onclick: () => edit(i.id) });
  }
  function check(i, on) {
    if (on) { before.set(i.id, i.status); just.add(i.id); }
    save(o => { o.status[i.id] = on ? 'order' : BOUGHT.includes(before.get(i.id)) ? 'need' : before.get(i.id) || 'need'; }); repaint(i.id);
  }
  /** 목록을 통째로 갈지 않고 바뀐 줄만 새로 그린다. 누르던 자리와 초점이 그대로다 */
  function repaint(id) {
    drawTop(); const i = find(id), old = [...list.querySelectorAll('.ck')].find(r => r.dataset.key === id); if (i && old) { const inBox = old.contains(document.activeElement), fresh = line(i); old.replaceWith(fresh); if (inBox) fresh.querySelector('input').focus({ preventScroll: true }); }
    list.querySelectorAll('.m-group').forEach(g => g.paint());
  }

  /* ---------- 품목 창 ---------- */
  async function edit(id) {
    const i = find(id), d = due.get(id); if (!i) return; let status = i.status;
    const num = (label, value, o) => { const f = field(label, { value: value == null ? '' : fmt.n(value), inputMode: 'numeric', suffix: '원', ...o }); f.input.addEventListener('focus', () => f.input.select()); return f; };
    const price = num(`단가(1${i.orderUnit})`, i.price, { hint: i.edited ? `처음 추정은 ${fmt.won(i.basePrice)}` : '추정값. 견적을 받으면 고쳐' }), paid = num('실제로 산 값', i.paid, { placeholder: '다 해서', hint: '적으면 주문한 걸로 쳐' }), total = h('b'), seg = h('div');
    const sum = () => { total.textContent = fmt.won(Math.round(i.orderQty * (digits(price.input.value) ?? i.basePrice ?? i.price))); }; price.input.addEventListener('input', sum); total.textContent = fmt.won(i.amount);
    const pick = v => { status = v; seg.replaceChildren(segmented(STATUS.map(([k, l]) => [k, l]), v, pick, '상태')); }; pick(status);
    const r = await modal({ title: i.name, body: h('div.v-materials.m-dlg', h('p.m-spec', i.spec), h('p.m-calc', `${qty(i)} 사면 `, total), seg, h('div.m-form', price, paid),
      group('', [d && row({ title: '주문', sub: `${d.task}에 써(${fmt.date(d.need)})`, value: `${fmt.date(d.order)}까지` }), row({ title: '사는 곳', value: i.where }), row({ title: '오는 데', value: `약 ${i.lead}일` }), i.labor > 0 && row({ title: '시공비 참고', sub: `${fmt.n(i.labor)}원/${i.unit} × ${fmt.n(i.qty, 1)}. 자재비에는 안 들어감`, value: fmt.man(i.laborAmount) })].filter(Boolean)),
      i.tip && h('p', i.tip), more('양을 이렇게 셌어', h('p', i.formula))), actions: [{ label: '취소', value: null }, ...(i.edited ? [{ label: '추정 단가로', value: 'base' }] : []), { label: '저장', value: 'ok', kind: 'primary' }] });
    if (!r || !alive) return; const p = r === 'base' ? null : digits(price.input.value), paidV = digits(paid.input.value);
    save(o => { if (p == null || p === (i.basePrice ?? i.price)) delete o.prices[id]; else o.prices[id] = p; if (paidV == null) delete o.paid[id]; else { o.paid[id] = paidV; if (!BOUGHT.includes(status)) status = 'order'; } if (status !== i.status || o.status[id]) o.status[id] = status; });
    if (BOUGHT.includes(status)) just.add(id); repaint(id);
  }

  /* ---------- 묶기 ---------- */
  function visible() {
    const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(i => (filter === 'all' || i.status === filter) && q.every(w => `${i.name} ${i.spec} ${i.group} ${i.where} ${stageOf(i.stage).name}`.toLowerCase().includes(w)));
  }
  function groups() {
    const vis = visible(), map = new Map(), put = (k, meta, i) => (map.get(k) || map.set(k, { key: k, ...meta, items: [] }).get(k)).items.push(i);
    if (view === 'stage') { vis.forEach(i => put('s-' + i.stage, { name: stageOf(i.stage).name, ord: STAGES.findIndex(s => s.id === i.stage) }, i)); return [...map.values()].sort((a, b) => a.ord - b.ord); }
    if (view === 'where') { vis.forEach(i => put('w-' + i.where, { name: i.where }, i)); return [...map.values()].sort((a, b) => sumOf(b.items) - sumOf(a.items)); }
    const today = new Date(); today.setHours(0, 0, 0, 0);
    vis.forEach(i => { const d = due.get(i.id); if (!d) return put('d-none', { name: '주문일 모름', ord: 9e15 }, i);
      if (real() && d.order < today && !BOUGHT.includes(i.status)) return put('d-late', { name: '주문할 날이 지남', ord: 0, late: true }, i);
      const half = d.order.getDate() <= 15 ? 0 : 1, y = d.order.getFullYear(), mo = d.order.getMonth(); put(`d-${y}-${mo}-${half}`, { name: `${y}년 ${mo + 1}월 ${half ? '16일부터' : '1~15일'}`, ord: new Date(y, mo, half ? 16 : 1).getTime() }, i); });
    map.forEach(g => g.items.sort((a, b) => (due.get(a.id)?.order || 0) - (due.get(b.id)?.order || 0)));
    return [...map.values()].sort((a, b) => a.ord - b.ord);
  }
  function drawList() {
    const gs = groups(), searching = !!query.trim() || filter !== 'all';
    if (!gs.length) { list.replaceChildren(h('div.m-empty', h('p', '맞는 자재가 없어.'), btn('다시 다 보기', () => { query = ''; filter = 'all'; drawTools(); drawList(); }))); return; }
    list.replaceChildren(h('div.rows', gs.map(g => section(g, searching))), view === 'when' && !due.size ? h('p.m-foot', '일정을 못 불러와서 주문일을 계산할 수 없어.') : '');
  }
  function section(g, force) {
    const isOpen = force || open.has(g.key), id = 'g-' + g.key.replace(/[^\w가-힣-]/g, '_'), panel = h('div.m-rows', { id, hidden: !isOpen }), total = h('span.r-v'), count = h('small'), el = h('section.m-group');
    const head = h('button.r.m-ghead', { type: 'button', 'aria-expanded': String(isOpen), 'aria-controls': id, onclick: () => { const v = panel.hidden; panel.hidden = !v; head.setAttribute('aria-expanded', String(v)); v ? open.add(g.key) : open.delete(g.key); if (v && !panel.childElementCount) fill(); } },
      h('span.r-t', h('b' + (g.late ? '.late' : ''), g.name), count), total, icon('chev', 16));
    const fill = () => panel.replaceChildren(h('div.m-gtools', picking ? btn('이 묶음 모두 고르기', () => { const all = g.items.every(i => sel.has(i.id)); g.items.forEach(i => all ? sel.delete(i.id) : sel.add(i.id)); fill(); drawBar(); }, { icon: 'check' }) : btn('이 묶음 주문 문자', () => orderText(g.items, g.name), { icon: 'copy' })), ...g.items.map(i => line(find(i.id) || i)));
    el.paint = () => { const l = g.items.map(i => find(i.id) || i), n = l.filter(i => BOUGHT.includes(i.status)).length; total.textContent = fmt.man(sumOf(l)); count.textContent = n ? `${l.length}개 중 ${n}개 주문함` : `${l.length}개`; };
    el.paint(); if (isOpen) fill(); el.append(h('h3', head), panel); return el;
  }

  /* ---------- 여러 개 고르기 ---------- */
  function setPicking(on) { picking = on; sel.clear(); drawTop(); drawList(); drawBar(); now.hidden = on; if (on) { tools.scrollIntoView({ block: 'start' }); } }
  function drawBar() {
    [...sel].forEach(id => { if (!find(id)) sel.delete(id); }); bar.hidden = !picking; if (!picking) return; const s = items.filter(i => sel.has(i.id));
    const st = h('select', { 'aria-label': '고른 품목 상태 바꾸기', disabled: !s.length, onchange: () => { const v = st.value; if (!v) return; save(o => s.forEach(i => { o.status[i.id] = v; })); drawTop(); drawList(); drawBar(); toast(`${s.length}개를 ${stName(v)}(으)로 바꿨어`); } }, h('option', { value: '' }, '상태 바꾸기'), STATUS.map(([v, l]) => h('option', { value: v }, l)));
    bar.replaceChildren(h('div.m-selinfo', h('b', s.length ? `${s.length}개` : '골라 봐'), s.length > 0 && h('span', fmt.man(sumOf(s)))), st, btn('주문 문자', () => orderText(s, '고른 자재'), { kind: 'primary', disabled: !s.length }), btn('끝', () => setPicking(false), { kind: 'ghost' }));
  }

  /* ---------- 주문 문자 ---------- */
  async function orderText(raw, title) {
    const its = raw.map(r => items.find(i => i.id === r.id) || r).filter(i => i.status !== 'in'); if (!its.length) return toast('다 들어온 묶음이야');
    const p = store.project, first = its.map(i => due.get(i.id)?.need).filter(Boolean).sort((a, b) => a - b)[0], real = !!p.meta.startDate;
    const make = kind => [kind === 'quote' ? '안녕하세요. 주택 신축 자재 견적 부탁드립니다.' : '안녕하세요. 아래 자재 주문합니다.', '', ...its.map((i, n) => `${n + 1}. ${i.name} / ${i.spec} / ${fmt.n(i.orderQty)}${i.orderUnit}`), '',
      `현장: ${p.meta.address || '(주소 입력)'}`, `희망 도착일: ${real && first ? fmt.date(first) : '(날짜 입력)'}`, '하차 방법: (지게차/인력/크레인 입력)', '', kind === 'quote' ? '단가, 부가세 포함 여부, 운반비, 납기를 적어서 회신 부탁드립니다.' : '합계 금액(부가세·운반비 포함)과 도착 시간 확인 부탁드립니다.'].join('\n');
    const ta = h('textarea.m-msg', { 'aria-label': '문자 내용', value: make('quote'), rows: 14 }), segBox = h('div'), kindSeg = k => segBox.replaceChildren(segmented([['quote', '견적 요청'], ['order', '주문']], k, v => { ta.value = make(v); kindSeg(v); mode = v; }, '문자 종류')); let mode = 'quote'; kindSeg('quote');
    const r = await modal({ title: `${title} 문자`, body: h('div.v-materials.m-dlg', segBox, ta, h('p.m-hint', `${its.length}개 품목. 복사하면 상태도 같이 바꿀 수 있어.`)), actions: [{ label: '닫기', value: null }, { label: '복사만', value: 'copy' }, { label: '복사하고 바꾸기', value: 'mark', kind: 'primary' }] });
    if (!r) return; await copy(ta.value);
    if (r === 'mark') { save(o => its.forEach(i => { if (mode === 'order' || (o.status[i.id] || 'need') === 'need') o.status[i.id] = mode; })); drawTop(); drawList(); drawBar(); }
  }

  /* ---------- 저장·근거 ---------- */
  const fileBase = () => store.project.meta.name.replace(/[\\/:*?"<>|]/g, '_');
  function openExport() {
    if (!items.length) return toast('내보낼 자재가 없어. 평면부터 그려'); const out = h('p.m-hint', { role: 'status' });
    const xl = btn('엑셀 저장', async () => { xl.disabled = true;
      try { const { buildBook } = await import('../export/book.js'), r = await buildBook(store.project, store.derived); await saveFile(`${fileBase()}_공사비내역.xlsx`, r.blob, r.blob.type); out.textContent = `자재비 ${fmt.won(r.totals.material)}, 총액 ${fmt.won(r.totals.total)}. 화면과 같은 값.`; }
      catch (e) { console.error(e); out.textContent = '엑셀 파일을 못 만들었어. CSV로 저장해.'; } finally { xl.disabled = false; } }, { icon: 'down', kind: 'primary' });
    modal({ title: '내보내기', body: h('div.v-materials.m-dlg.m-export', h('section', h('h4', '엑셀 내역서'), h('p', '업체와 단가를 맞출 때. 요약, 공종별 내역, 자재 주문표 세 장. 노란 칸의 단가를 고치면 합계가 따라 바뀌어.'), xl, out),
      h('section', h('h4', 'CSV 목록'), h('p', '다른 표 프로그램이나 장부 앱에 옮겨 넣을 때. 한 장짜리 표라 계산식은 없어.'), btn('CSV 저장', saveCsv, { icon: 'down' }))) });
  }
  function saveCsv() {
    const rows = [['공정', '분류', '품목', '규격', '정미 수량', '단위', '할증(%)', '주문량', '주문 단위', '단가(원)', '금액(원)', '단가 고침', '상태', '실제로 산 값(원)', '구매처', '납기(일)', '주문일', '물량 계산', '알아둘 것'], ...items.map(i => [stageOf(i.stage).name, i.group, i.name, i.spec, i.qty, i.unit, i.waste, i.orderQty, i.orderUnit, i.price, i.amount, i.edited ? '예' : '', stName(i.status), i.paid ?? '', i.where, i.lead, due.get(i.id) ? fmt.iso(due.get(i.id).order) : '', i.formula, i.tip]), [], ['합계', '', '', '', '', '', '', '', '', '', items.reduce((s, i) => s + i.amount, 0), '', '', items.reduce((s, i) => s + (i.paid || 0), 0)], [`단가는 ${PRICE_AS_OF} 기준 추정 대표값, 부가세 별도. 견적으로 확인할 것`]];
    saveFile(`${fileBase()}-자재목록.csv`, csv(rows), 'text/csv');
  }
  async function showBasis() {
    const n = Object.keys(ext().prices).length;
    const r = await modal({ title: '단가와 물량 근거', body: h('div.v-materials.m-dlg.m-basis', PRICE_NOTES.map(p => h('div', h('h4', p.name), h('p', p.text, p.url && [' ', h('a', { href: p.url, target: '_blank', rel: 'noopener' }, '출처')]))),
      h('h4', '할증'), h('p', '자르고 버리는 몫. 표준품셈 관행을 참고한 값이고 2025년판 원문과 대조하지는 못했어. 현장 손실이 크면 단가나 주문량으로 조정해.'), h('h4', '물량'), h('p', '설계 화면의 벽·창·지붕 치수에서 바로 계산. 기초판 윗면은 1층 마감바닥보다 25cm 아래로 가정. 전기·배관 길이는 방 종류별 추정이라 실제와 가장 많이 달라.'), h('p.m-hint', `확인일 ${PRICE_AS_OF.replace(/-/g, '.')}`)),
      actions: [...(n ? [{ label: `고친 단가 ${n}개 되돌리기`, value: 'reset', kind: 'danger' }] : []), { label: '닫기', value: null }] });
    if (r === 'reset' && await confirmBox('단가 되돌리기', `직접 고친 단가 ${n}개를 처음 추정값으로 바꿔. 상태와 산 값은 그대로.`, '되돌리기')) { save(o => { o.prices = {}; }); drawTop(); drawList(); drawBar(); }
  }

  /* ---------- 고르는 법 ---------- */
  const guideView = () => [...new Set(GUIDE.map(g => g.cat))].map(c => h('section.m-guide', h('h2', c), h('div.rows', GUIDE.filter(g => g.cat === c).map(g => h('details', h('summary', h('span', g.title), icon('chev', 16)), h('div.m-gbody', h('p', g.what), h('dl', g.pick.map(([a, b]) => h('div', h('dt', a), h('dd', b)))), h('p', h('b', '받을 때 '), g.check)))))));

  function drawTools() {
    const search = h('input', { type: 'search', value: query, placeholder: '자재 찾기', 'aria-label': '자재 이름, 규격, 사는 곳으로 찾기', oninput: () => { query = search.value; drawList(); } });
    const pick = (label, opts, cur, on) => h('select', { 'aria-label': label, onchange: e => on(e.target.value) }, opts.map(([v, l]) => h('option', { value: v, selected: v === cur }, l)));
    tools.replaceChildren(h('h2', '전체'), h('div.m-search', icon('search', 18), search), pick('묶는 방법', [['stage', '공사 순서대로'], ['where', '사는 곳별'], ['when', '주문할 날별']], view, v => { view = v; drawList(); }), pick('상태로 거르기', [['all', '모든 상태'], ...STATUS], filter, v => { filter = v; drawList(); }));
  }
  function draw() {
    if (!alive) return; bar.hidden = true;
    if (nav.cur === 'guide') { root.replaceChildren(innerHead(nav, '자재', '고르는 법', '이름이 비슷해서 헷갈리는 자재만 모았어.'), ...guideView()); return; }
    if (!items.length) { root.replaceChildren(pageHead('자재'), h('div.m-empty', h('p', '방이 하나도 없어서 물량을 셀 수 없어.'), btn('평면부터 그리기', () => ctx.go('plan'), { kind: 'primary' }))); return; }
    root.replaceChildren(pageHead('자재', null, btn('여러 개 고르기', () => setPicking(!picking), { icon: 'check' }), btn('내보내기', openExport, { icon: 'down' }), btn('단가 근거', showBasis, { icon: 'info' })), hero, now, tools, list,
      h('div.m-help', group('', [row({ icon: 'help', title: '헷갈리는 자재 고르는 법', sub: '구조목과 각재, 석고보드 색깔, 전선 굵기', onclick: () => nav.to('guide') })], '전기·가스·정화조는 면허업체가 시공해야 해.')), bar);
    drawTop(); drawTools(); drawList(); drawBar();
  }

  nav = pages(['home', 'guide'], draw); recalc(); draw();
  import('../engine/schedule.js').then(m => { if (!alive) return; sched = m; plan(); if (nav.cur === 'home' && items.length) { drawTop(); if (view === 'when') drawList(); } }).catch(() => {});
  const off = store.subscribe((p, why = '') => { if (mine || (String(why).startsWith('ext:') && !/^ext:(materials|schedule)$/.test(why))) return; recalc(); draw(); });
  return () => { alive = false; nav.stop(); off(); };
}
