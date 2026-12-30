// 자재 구매: 물량표를 공정별·구매처별·주문시기별로 보고 단가·상태·실제 가격을 적는다.
import { h, icon, btn, field, modal, toast, note, segmented, pageHead, fmt, confirmBox } from '../core/ui.js';
import { saveFile, csv, copy } from '../core/files.js';
import { computeBOQ, applyPrices, PRICE_NOTES, PRICE_AS_OF } from '../engine/boq.js';
import { STAGES, stageOf } from '../data/stages.js';
import { GUIDE } from '../materials/guide.js';

// 매번 새 객체로: store.setExt 는 저장칸이 비어 있으면 넘긴 기본값을 그대로 고쳐 쓴다
const init = () => ({ prices: {}, status: {}, paid: {} });
const STATUS = [['need', '필요'], ['quote', '견적'], ['order', '주문'], ['in', '입고']], stName = s => STATUS.find(x => x[0] === s)?.[1] || '필요';
const digits = v => { const s = String(v).replace(/[^\d.]/g, ''); return s === '' ? null : Math.round(+s) || 0; };

export function mount(root, ctx) {
  const { store } = ctx;
  let tab = 'list', view = 'stage', query = '', filter = 'all', items = [], due = new Map(), mine = false, alive = true, sched = null;
  const open = new Set(), sel = new Set();
  const ext = () => store.ext('materials', init());
  const save = fn => { mine = true; try { store.setExt('materials', fn, init()); } finally { mine = false; } recalc(); };

  const body = h('div.m-body'), summary = h('section.m-sum', { 'aria-label': '자재비 합계' }), bar = h('div.m-selbar', { hidden: true }), list = h('div.m-list');
  root.append(h('div.view.v-materials',
    pageHead('자재 구매', null, btn('내보내기', openExport, { icon: 'down' }), btn('단가 근거', showBasis, { icon: 'info' })), body, bar));

  function recalc() { const e = ext(); items = applyPrices(computeBOQ(store.project, store.derived), e.prices).map(i => ({ ...i, status: e.status[i.id] || 'need', paid: e.paid[i.id] })); plan(); drawSummary(); }
  /** 공정표가 있으면 작업 시작일에서 납기를 거꾸로 빼 주문일을 구한다 */
  function plan() {
    due = new Map(); if (!sched) return;
    try { const tasks = sched.computeSchedule(store.project, store.derived); sched.orderPlan(tasks, items).forEach(g => g.items.forEach(i => due.set(i.id, { order: g.order, need: g.need, task: g.taskName }))); } catch (e) { console.warn('주문일 계산 실패', e); }
  }

  /* ---------- 합계 ---------- */
  function drawSummary() {
    const est = items.reduce((s, i) => s + i.amount, 0), bought = items.filter(i => i.paid != null), spent = bought.reduce((s, i) => s + i.paid, 0), left = items.filter(i => i.paid == null).reduce((s, i) => s + i.amount, 0), diff = spent - bought.reduce((s, i) => s + i.amount, 0), n = items.filter(i => i.status === 'in').length;
    const cell = (k, v, sub, cls = '') => h('div' + cls, h('span', k), h('b', v), h('small', sub));
    summary.replaceChildren(cell('예상 자재비', fmt.man(est), `${items.length}개 품목, 부가세 별도`, '.main'),
      cell('실제로 산 값', fmt.man(spent), bought.length ? `${bought.length}개 품목 ${diff === 0 ? '예상과 같음' : diff > 0 ? `예상보다 ${fmt.man(diff)} 더 씀` : `예상보다 ${fmt.man(-diff)} 아낌`}` : '산 가격을 적으면 쌓여'),
      cell('앞으로 살 값', fmt.man(left), `최종 예상 ${fmt.man(spent + left)}`), cell('현장 도착', `${n}/${items.length}`, `주문 중 ${items.filter(i => i.status === 'order').length}개`));
  }

  /* ---------- 묶기 ---------- */
  function visible() {
    const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(i => (filter === 'all' || i.status === filter) && q.every(w => `${i.name} ${i.spec} ${i.group} ${i.where} ${stageOf(i.stage).name}`.toLowerCase().includes(w)));
  }
  function groups() {
    const vis = visible(), map = new Map(), put = (k, meta, i) => (map.get(k) || map.set(k, { key: k, ...meta, items: [] }).get(k)).items.push(i);
    if (view === 'stage') { vis.forEach(i => put('s-' + i.stage, { name: stageOf(i.stage).name, sub: stageOf(i.stage).desc, ord: STAGES.findIndex(s => s.id === i.stage) }, i)); return [...map.values()].sort((a, b) => a.ord - b.ord); }
    if (view === 'where') { vis.forEach(i => put('w-' + i.where, { name: i.where }, i)); return [...map.values()].sort((a, b) => sumOf(b) - sumOf(a)); }
    const today = new Date(); today.setHours(0, 0, 0, 0); const real = !!store.project.meta.startDate;
    vis.forEach(i => { const d = due.get(i.id); if (!d) return put('d-none', { name: '주문일 모름', sub: '공정표에서 쓰는 날을 못 찾음', ord: 9e15 }, i);
      if (real && d.order < today && ['need', 'quote'].includes(i.status)) return put('d-late', { name: '지금 주문', sub: '주문할 날이 이미 지났어', ord: 0, late: true }, i);
      const half = d.order.getDate() <= 15 ? 0 : 1, y = d.order.getFullYear(), mo = d.order.getMonth(); put(`d-${y}-${mo}-${half}`, { name: `${y}년 ${mo + 1}월 ${half ? '16일부터' : '1~15일'}`, ord: new Date(y, mo, half ? 16 : 1).getTime() }, i); });
    map.forEach(g => g.items.sort((a, b) => (due.get(a.id)?.order || 0) - (due.get(b.id)?.order || 0)));
    return [...map.values()].sort((a, b) => a.ord - b.ord);
  }
  const sumOf = g => g.items.reduce((s, i) => s + i.amount, 0);

  /* ---------- 목록 ---------- */
  function drawList() {
    const gs = groups(), searching = !!query.trim() || filter !== 'all';
    if (!items.length) { list.replaceChildren(h('div.m-empty', h('p', '방이 하나도 없어서 물량을 셀 수 없어.'), btn('평면부터 그리기', () => ctx.go('plan'), { kind: 'primary' }))); return; }
    if (!gs.length) { list.replaceChildren(h('div.m-empty', h('p', '맞는 자재가 없어.'), btn('조건 지우기', () => { query = ''; filter = 'all'; drawBody(); }))); return; }
    const kids = [];
    if (view === 'when') kids.push(sched && due.size ? h('p.m-hint', store.project.meta.startDate ? '공정표의 쓰는 날에서 납기와 여유 3일을 뺀 주문일 순서.' : '시작일을 아직 안 정해서 오늘 준비를 시작한다고 보고 계산. ', !store.project.meta.startDate && h('button.m-link', { type: 'button', onclick: () => ctx.go('schedule') }, '공정표에서 시작일 정하기')) : note('info', '공정표를 불러오지 못해 주문일을 계산할 수 없어.'));
    if (!searching && !gs.some(g => open.has(g.key))) open.add(gs[0].key);
    gs.forEach(g => kids.push(section(g, searching)));
    list.replaceChildren(...kids);
  }
  function section(g, force) {
    const isOpen = force || open.has(g.key), id = 'g-' + g.key.replace(/[^\w가-힣-]/g, '_'), panel = h('div.m-rows', { id, hidden: !isOpen }), total = h('b.m-gsum'), count = h('span.m-gcount');
    const head = h('button.m-ghead', { type: 'button', 'aria-expanded': String(isOpen), 'aria-controls': id, onclick: () => { const v = panel.hidden; panel.hidden = !v; head.setAttribute('aria-expanded', String(v)); v ? open.add(g.key) : open.delete(g.key); if (v && !panel.childElementCount) fill(); } },
      icon('right', 18), h('span.m-gname' + (g.late ? '.late' : ''), g.name), count, total);
    const paint = () => { const now = g.items.map(i => items.find(x => x.id === i.id) || i); total.textContent = fmt.man(now.reduce((s, i) => s + i.amount, 0)); const n = now.filter(i => i.status === 'in').length; count.textContent = `${now.length}개` + (n ? `, 입고 ${n}` : ''); };
    const fill = () => panel.replaceChildren(h('div.m-gtools', g.sub && h('p', g.sub), h('div.row', btn('전부 선택', () => { const all = g.items.every(i => sel.has(i.id)); g.items.forEach(i => all ? sel.delete(i.id) : sel.add(i.id)); panel.querySelectorAll('.m-pick input').forEach(c => { c.checked = !all; }); drawBar(); }, { icon: 'check' }), btn('주문 문자', () => orderText(g.items, g.name), { icon: 'copy' }))),
      h('div.m-row.m-cols', { 'aria-hidden': 'true' }, h('span'), h('span', '품목'), h('span.r', '주문량'), h('span.r', '단가(원)'), h('span.r', '금액'), h('span', '상태'), h('span.r', '산 값(원)')), ...g.items.map(i => row(i, paint)));
    paint(); if (isOpen) fill();
    return h('section.m-group', h('h2', head), panel);
  }
  function row(it, repaint) {
    let i = it; const amt = h('b'), base = h('small'), detail = h('div.m-detail', { hidden: true });
    const refresh = () => { i = items.find(x => x.id === it.id) || i; amt.textContent = fmt.won(i.amount); base.textContent = i.edited ? `처음 추정 ${fmt.n(i.basePrice)}` : ''; el.dataset.status = i.status; repaint(); drawBar(); };
    const money = (label, value, commit, ph) => { let was = ''; const inp = h('input', { type: 'text', inputMode: 'numeric', 'aria-label': `${i.name} ${label}`, value: value == null ? '' : fmt.n(value), placeholder: ph || '', onfocus: () => { was = inp.value; inp.select(); }, onkeydown: e => { if (e.key === 'Enter') inp.blur(); }, onblur: () => { if (inp.value === was) return; const v = digits(inp.value); inp.value = fmt.n(commit(v) ?? 0); if (v == null && ph) inp.value = ''; refresh(); } }); inp.setAttribute('type', 'text'); return inp; };
    const price = money('단가', i.price, v => { save(o => { if (v == null || v === (i.basePrice ?? i.price)) delete o.prices[i.id]; else o.prices[i.id] = v; }); return items.find(x => x.id === i.id).price; });
    const paid = money('실제로 산 값', i.paid, v => { save(o => { if (v == null) delete o.paid[i.id]; else { o.paid[i.id] = v; if (!['order', 'in'].includes(o.status[i.id])) o.status[i.id] = 'order'; } }); status.value = items.find(x => x.id === i.id).status; return v; }, '총액');
    const status = h('select', { 'aria-label': `${i.name} 상태`, onchange: () => { save(o => { o.status[i.id] = status.value; }); refresh(); } }, STATUS.map(([v, l]) => h('option', { value: v, selected: v === i.status }, l)));
    const more = h('button.m-name', { type: 'button', 'aria-expanded': 'false', onclick: () => { detail.hidden = !detail.hidden; more.setAttribute('aria-expanded', String(!detail.hidden)); const d = due.get(i.id); detail.replaceChildren(h('dl', h('dt', '물량 계산'), h('dd', i.formula), i.tip && [h('dt', '알아둘 것'), h('dd', i.tip)], h('dt', '사는 곳'), h('dd', `${i.where}, 주문 후 약 ${i.lead}일`), d && [h('dt', '주문일'), h('dd', `${fmt.date(d.order)}까지. ${d.task}(${fmt.date(d.need)})에 씀`)], i.labor > 0 && [h('dt', '시공비 참고'), h('dd', `${fmt.n(i.labor)}원/${i.unit} × ${fmt.n(i.qty, 1)} = ${fmt.man(i.laborAmount)}. 자재비 합계에는 안 들어감`)])); } }, h('span', i.name), h('small', i.spec));
    const el = h('div.m-row', { dataset: { status: i.status } }, h('label.m-pick', h('input', { type: 'checkbox', checked: sel.has(i.id), 'aria-label': `${i.name} 선택`, onchange: e => { e.target.checked ? sel.add(i.id) : sel.delete(i.id); drawBar(); } })), more,
      h('div.m-qty', h('b', fmt.n(i.orderQty)), ' ', h('span', i.orderUnit)), h('label.m-price', h('span.m-lab', '단가'), price, base), h('div.m-amt', h('span.m-lab', '금액'), amt), h('label.m-status', h('span.m-lab', '상태'), status), h('label.m-paid', h('span.m-lab', '산 값'), paid), detail);
    amt.textContent = fmt.won(i.amount); base.textContent = i.edited ? `처음 추정 ${fmt.n(i.basePrice)}` : ''; return el;
  }

  /* ---------- 선택 막대 ---------- */
  function drawBar() {
    [...sel].forEach(id => { if (!items.some(i => i.id === id)) sel.delete(id); });
    const s = items.filter(i => sel.has(i.id)); bar.hidden = !s.length || tab !== 'list'; if (bar.hidden) return;
    const st = h('select', { 'aria-label': '선택한 품목 상태 바꾸기', onchange: () => { const v = st.value; if (!v) return; save(o => s.forEach(i => { o.status[i.id] = v; })); drawList(); drawBar(); toast(`${s.length}개를 ${stName(v)}(으)로 바꿈`); } }, h('option', { value: '' }, '상태 바꾸기'), STATUS.map(([v, l]) => h('option', { value: v }, l)));
    bar.replaceChildren(h('div.m-selinfo', h('b', `${s.length}개 선택`), h('span', fmt.man(s.reduce((a, i) => a + i.amount, 0)))), st, btn('주문 문자', () => orderText(s, '선택한 자재'), { icon: 'copy', kind: 'primary' }), btn('', () => { sel.clear(); list.querySelectorAll('.m-pick input').forEach(c => { c.checked = false; }); drawBar(); }, { icon: 'x', kind: 'ghost', title: '선택 해제' }));
  }

  /* ---------- 주문 문자 ---------- */
  async function orderText(raw, title) {
    const its = raw.map(r => items.find(i => i.id === r.id) || r).filter(i => i.status !== 'in'); if (!its.length) return toast('전부 입고된 묶음이야');
    const p = store.project, first = its.map(i => due.get(i.id)?.need).filter(Boolean).sort((a, b) => a - b)[0], real = !!p.meta.startDate;
    const make = kind => [kind === 'quote' ? '안녕하세요. 주택 신축 자재 견적 부탁드립니다.' : '안녕하세요. 아래 자재 주문합니다.', '', ...its.map((i, n) => `${n + 1}. ${i.name} / ${i.spec} / ${fmt.n(i.orderQty)}${i.orderUnit}`), '',
      `현장: ${p.meta.address || '(주소 입력)'}`, `희망 도착일: ${real && first ? fmt.date(first) : '(날짜 입력)'}`, '하차 방법: (지게차/인력/크레인 입력)', '', kind === 'quote' ? '단가, 부가세 포함 여부, 운반비, 납기를 적어서 회신 부탁드립니다.' : '합계 금액(부가세·운반비 포함)과 도착 시간 확인 부탁드립니다.'].join('\n');
    const ta = h('textarea.m-msg', { 'aria-label': '문자 내용', value: make('quote'), rows: 14 }), segBox = h('div'), kindSeg = k => segBox.replaceChildren(segmented([['quote', '견적 요청'], ['order', '주문']], k, v => { ta.value = make(v); kindSeg(v); mode = v; }, '문자 종류')); let mode = 'quote'; kindSeg('quote');
    const r = await modal({ title: `${title} 문자`, body: h('div.v-materials.m-msgbox', segBox, ta, h('p.m-hint', `${its.length}개 품목. 복사하면 상태도 같이 바꿀 수 있어.`)), actions: [{ label: '닫기', value: null }, { label: '복사만', value: 'copy' }, { label: '복사하고 상태 바꾸기', value: 'mark', kind: 'primary' }] });
    if (!r) return; await copy(ta.value);
    if (r === 'mark') { save(o => its.forEach(i => { if (mode === 'order' || (o.status[i.id] || 'need') === 'need') o.status[i.id] = mode; })); drawList(); drawBar(); }
  }

  /* ---------- 저장·근거 ---------- */
  const fileBase = () => store.project.meta.name.replace(/[\\/:*?"<>|]/g, '_');
  function openExport() {
    if (!items.length) return toast('내보낼 자재가 없어. 평면부터 그려'); const out = h('p.m-hint', { role: 'status' });
    const xl = btn('엑셀 저장', async () => { xl.disabled = true;
      try { const { buildBook } = await import('../export/book.js'), r = await buildBook(store.project, store.derived); await saveFile(`${fileBase()}_공사비내역.xlsx`, r.blob, r.blob.type); out.textContent = `자재비 ${fmt.won(r.totals.material)}, 총액 ${fmt.won(r.totals.total)}. 화면과 같은 값.`; }
      catch (e) { console.error(e); out.textContent = '엑셀 파일을 못 만들었어. CSV로 저장해.'; } finally { xl.disabled = false; } }, { icon: 'down', kind: 'primary' });
    modal({ title: '내보내기', body: h('div.v-materials.m-export', h('section', h('h4', '엑셀 내역서'), h('p', '업체와 단가를 맞출 때. 요약, 공종별 내역, 자재 주문표 세 장. 노란 칸의 단가를 고치면 합계가 따라 바뀌어.'), xl, out),
      h('section', h('h4', 'CSV 목록'), h('p', '다른 표 프로그램이나 장부 앱에 옮겨 넣을 때. 한 장짜리 표라 계산식은 없어.'), btn('CSV 저장', saveCsv, { icon: 'down' }))) });
  }
  function saveCsv() {
    const rows = [['공정', '분류', '품목', '규격', '정미 수량', '단위', '할증(%)', '주문량', '주문 단위', '단가(원)', '금액(원)', '단가 고침', '상태', '실제로 산 값(원)', '구매처', '납기(일)', '주문일', '물량 계산', '알아둘 것'], ...items.map(i => [stageOf(i.stage).name, i.group, i.name, i.spec, i.qty, i.unit, i.waste, i.orderQty, i.orderUnit, i.price, i.amount, i.edited ? '예' : '', stName(i.status), i.paid ?? '', i.where, i.lead, due.get(i.id) ? fmt.iso(due.get(i.id).order) : '', i.formula, i.tip]), [], ['합계', '', '', '', '', '', '', '', '', '', items.reduce((s, i) => s + i.amount, 0), '', '', items.reduce((s, i) => s + (i.paid || 0), 0)], [`단가는 ${PRICE_AS_OF} 기준 추정 대표값, 부가세 별도. 견적으로 확인할 것`]];
    saveFile(`${fileBase()}-자재목록.csv`, csv(rows), 'text/csv');
  }
  async function showBasis() {
    const n = Object.keys(ext().prices).length;
    const r = await modal({ title: '단가와 물량 근거', body: h('div.v-materials.m-basis', PRICE_NOTES.map(p => h('div', h('h4', p.name), h('p', p.text, p.url && [' ', h('a', { href: p.url, target: '_blank', rel: 'noopener' }, '출처')]))),
      h('h4', '할증'), h('p', '자르고 버리는 몫. 표준품셈 관행을 참고한 값이고 2025년판 원문과 대조하지는 못했어. 현장 손실이 크면 단가나 주문량으로 조정해.'), h('h4', '물량'), h('p', '설계 화면의 벽·창·지붕 치수에서 바로 계산. 기초판 윗면은 1층 마감바닥보다 25cm 아래로 가정. 전기·배관 길이는 방 종류별 추정이라 실제와 가장 많이 달라.'), h('p.m-hint', `확인일 ${PRICE_AS_OF.replace(/-/g, '.')}`)),
      actions: [...(n ? [{ label: `고친 단가 ${n}개 되돌리기`, value: 'reset', kind: 'danger' }] : []), { label: '닫기', value: null }] });
    if (r === 'reset' && await confirmBox('단가 되돌리기', `직접 고친 단가 ${n}개를 처음 추정값으로 바꿔. 상태와 산 값은 그대로.`, '되돌리기')) { save(o => { o.prices = {}; }); drawList(); drawBar(); }
  }

  /* ---------- 고르는 법 ---------- */
  function guideView() {
    const cats = [...new Set(GUIDE.map(g => g.cat))];
    return h('div.m-guide', cats.map(c => h('section', h('h2', c), GUIDE.filter(g => g.cat === c).map(g => h('details', h('summary', h('span', g.title), icon('right', 18)), h('div.m-gbody', h('p', g.what), h('dl', g.pick.map(([a, b]) => [h('dt', a), h('dd', b)])), h('p.m-check', h('b', '받을 때 '), g.check)))))));
  }

  function drawBody() {
    const tabs = segmented([['list', '구매 목록'], ['guide', '헷갈리는 자재 고르기']], tab, v => { tab = v; drawBody(); }, '화면 선택');
    if (tab === 'guide') { body.replaceChildren(tabs, guideView()); drawBar(); return; }
    const search = h('input', { type: 'search', value: query, placeholder: '자재 이름, 규격, 구매처 찾기', 'aria-label': '자재 검색', oninput: () => { query = search.value; drawList(); } }); search.setAttribute('type', 'search');
    const f = h('select', { 'aria-label': '상태로 거르기', onchange: () => { filter = f.value; drawList(); } }, [['all', '모든 상태'], ...STATUS].map(([v, l]) => h('option', { value: v, selected: v === filter }, l)));
    const vbox = h('div.m-viewseg'), vseg = () => vbox.replaceChildren(segmented([['stage', '공정별'], ['where', '구매처별'], ['when', '주문시기별']], view, v => { view = v; vseg(); drawList(); }, '묶는 방법')); vseg();
    body.replaceChildren(tabs, summary, h('div.m-tools', vbox, h('div.m-search', icon('search', 18), search), f), list, h('p.m-foot', '단가는 전부 추정 대표값. 견적을 받으면 단가 칸을 눌러 고쳐. 전기·가스·정화조는 면허업체가 시공해야 해.'));
    drawList(); drawBar();
  }

  recalc(); drawBody();
  import('../engine/schedule.js').then(m => { if (!alive) return; sched = m; plan(); if (view === 'when' && tab === 'list') drawList(); }).catch(() => {});
  const off = store.subscribe((p, why = '') => { if (mine || (String(why).startsWith('ext:') && !/^ext:(materials|schedule)$/.test(why))) return; recalc(); if (tab === 'list') { drawList(); drawBar(); } });
  return () => { alive = false; off(); };
}
