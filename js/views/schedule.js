// 일정: 언제 들어가나 → 이번 주에 할 일 → 더 보기(전체 일정, 자재 주문, 공정률)
import { h, icon, btn, field, badge, note, segmented, pageHead, fmt, modal, toast, group, row } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { STAGES, stageOf } from '../data/stages.js';
import { computeSchedule, summarize, orderPlan, alerts, toICS, startForGroundbreak, permitGuess, parseDay, dn, toDate, fresh, SOURCES, CHECKED_AT } from '../engine/schedule.js';
import { gantt } from '../schedule/gantt.js';
import { progressData, progressNote, progressTab, gapText } from '../schedule/progress-view.js';
import { openTask, addTask, finishTask, startTask, STATUS } from '../schedule/task-dialog.js';
import { pages, innerHead, fold, checkRow, ask } from '../work/pages.js';
const wd = '일월화수목금토', md = d => `${d.getMonth() + 1}.${d.getDate()}(${wd[d.getDay()]})`, range = t => +t.start === +t.end ? md(t.start) : `${md(t.start)}부터 ${md(t.end)}까지`;

export async function mount(root, ctx) {
  const { store } = ctx, narrow = matchMedia('(max-width:700px)'); let computeBOQ = null, changeTotals = null;
  try { ({ computeBOQ } = await import('../engine/boq.js')); } catch (e) { console.warn('자재 목록 없음', e); }
  try { ({ changeTotals } = await import('../team/changes.js')); } catch (e) { console.warn('설계변경 없음', e); }
  const ui = { view: 'list', zoom: 'week', closed: new Set(), lists: new Set(), crit: false, selected: null, open: new Set(), all: new Set() }; let tasks = [], orders = [], sum = null, scroll = null, nav = null;
  const now = () => new Date(), set = fn => store.setExt('schedule', fn, fresh()), open = async id => { ui.selected = id; if (nav.cur === 'all' && ui.view === 'gantt') draw(); await openTask(ctx, tasks, orders, id); if (root.isConnected) draw(); };
  const parse = s => fmt.parse(s), fixed = () => parseDay(store.project.meta.startDate) != null;

  /* ---------- 시작일 ---------- */
  async function pickStart() {
    const f = field('준비 시작일', { type: 'date', id: 'sch-start', value: store.project.meta.startDate || fmt.iso(now()), hint: '설계사무소에 처음 전화하는 날로 잡아' });
    const r = await modal({ title: '언제 시작해?', body: h('div.v-schedule.taskdlg', f, h('p.mute', '땅 파고 싶은 날이 정해져 있으면 그 날에서 거꾸로 잡아 줄게.')), actions: [{ label: '착공일에 맞추기', value: 'fit' }, { label: '저장', value: 'ok', kind: 'primary' }] });
    if (r === 'fit') return fitStart(); if (!r) return; const v = f.value();
    if (!v || parseDay(v) == null) return toast('날짜를 다시 봐', 'bad'); if (v !== store.project.meta.startDate) store.update(p => { p.meta.startDate = v; }, '공사 시작일');
  }
  async function fitStart() {
    const f = field('땅 파고 싶은 날', { type: 'date', value: sum ? fmt.iso(sum.groundbreak) : '', hint: '설계와 신고에 걸리는 날을 거꾸로 빼서 준비 시작일을 정해' });
    if (!await ask('착공일에 맞추기', f, '맞추기')) return;
    const s = startForGroundbreak(store.project, store.derived, f.value()); if (!s) return toast('날짜를 다시 봐', 'bad');
    store.update(p => { p.meta.startDate = s; }, '공사 시작일'); toast(s < fmt.iso(now()) ? `${fmt.date(parse(s))}에 시작했어야 해. 착공일을 늦춰` : `준비는 ${fmt.date(parse(s))}부터`, s < fmt.iso(now()) ? 'bad' : '');
  }
  async function exportFiles() {
    const v = await modal({ title: '내보내기', body: h('p', '달력 파일은 휴대폰이나 구글 캘린더에 넣어. 검측과 주문 마감은 하루 전에 알려 줘. 표 파일은 엑셀에서 열려.'), actions: [{ label: '표(.csv)', value: 'csv' }, { label: '달력(.ics)', value: 'ics', kind: 'primary' }] }), base = (store.project.meta.name || '우리 집').replace(/[\\/:*?"<>|]/g, '');
    if (v === 'ics') saveFile(`${base}-공정.ics`, toICS(tasks, orders.filter(o => !o.started), store.project.meta.name), 'text/calendar');
    if (v === 'csv') saveFile(`${base}-공정표.csv`, csv([['단계','작업','담당','시작','끝','작업일수','상태','주공정','여유(일)','검측','날씨','앞 작업','기간 근거'], ...tasks.map(t => [stageOf(t.stage).name, t.name, t.who, fmt.iso(t.start), fmt.iso(t.end), t.days, STATUS[t.status][1], t.critical ? '예' : '', t.float ?? '', t.hold ? '예' : '', t.weatherNote || t.weather, t.deps.map(i => tasks.find(x => x.id === i)?.name).join(' / '), t.basis]), [], ['주문일','자재','도착까지(일)','필요한 날','작업'], ...orders.map(o => [fmt.iso(o.order), o.names.join(' / '), o.lead, fmt.iso(o.need), o.taskName])]), 'text/csv');
  }

  function compute() {
    tasks = computeSchedule(store.project, store.derived, { today: now() }); sum = summarize(tasks); orders = [];
    if (computeBOQ && tasks.length) try { orders = orderPlan(tasks, computeBOQ(store.project, store.derived)); } catch (e) { console.warn(e); }
  }
  function draw() {
    const old = root.querySelector('.gantt'); if (old) scroll = [old.scrollLeft, old.scrollTop];
    compute(); const S = store.ext('schedule', fresh()); root.classList.toggle('wide', nav.cur === 'all' && ui.view === 'gantt' && !narrow.matches);
    const act = [btn('작업 추가', () => addTask(ctx, tasks), { icon: 'plus' }), btn('내보내기', exportFiles, { icon: 'down' })];
    if (!tasks.length) return root.replaceChildren(pageHead('일정'), h('div.empty', h('p', '방이 하나도 없어. 평면부터 그려.'), btn('평면으로', () => ctx.go('plan'), { kind: 'primary' })));
    let change = null; try { change = changeTotals?.(store.ext('changes', { list: [] })); } catch (e) { console.warn(e); }
    const prog = progressData({ tasks, records: S.records, today: now(), fixed: fixed(), change });
    if (nav.cur === 'all') drawAll(act);
    else if (nav.cur === 'orders') root.replaceChildren(innerHead(nav, '일정', '자재 주문', '오는 날과 여유 3일을 거꾸로 뺀 날짜야. 공사가 밀리면 같이 밀려.'), orderView(S));
    else if (nav.cur === 'progress') root.replaceChildren(innerHead(nav, '일정', '공정률'), prog.on ? progressTab(prog, open) : h('div.empty', h('p', '끝낸 일에 동그라미를 누르면 공정률이 나와.')));
    else root.replaceChildren(...home(S, prog, act));
  }

  /* ---------- 첫 화면 ---------- */
  function home(S, prog, act) {
    const real = fixed(), slip = sum.slip > 0 ? ` 처음 계획보다 ${sum.slip}일 늦어.` : sum.slip < 0 ? ` 처음 계획보다 ${-sum.slip}일 빨라.` : sum.doneCount ? ' 계획대로 가고 있어.' : '';
    const warn = alerts(tasks).map(a => note(a.kind, a.text, a.fix === 'winter' && !S.avoidWinter && h('div.act', btn('겨울 콘크리트 피하기', () => { set(o => { o.avoidWinter = true; }); toast('콘크리트를 3월 이후로 미뤘어'); }))));
    const due = orders.filter(o => !o.started && !S.orders?.[o.key] && dn(o.order) <= dn(now()) + 14).length;
    return [pageHead('일정', null, ...act), h('section.hero', h('p', real ? '입주 예정일' : '오늘 시작하면 입주는'), h('strong', fmt.date(sum.move)), h('p.sub', `땅은 ${fmt.date(sum.groundbreak)}에 파고, 공사는 ${Math.round(sum.buildDays / 30.4 * 10) / 10}개월 걸려.${real ? slip : ''}`), !real && btn('시작일 정하기', pickStart, { kind: 'primary' })),
      h('div.warns', progressNote(prog, open), warn[0], warn.length > 1 && fold(ui.open, 'warn', `조심할 것 ${warn.length - 1}개 더`, h('div.warns', warn.slice(1)))), ...week(S),
      group('더 보기', [row({ icon: 'cal', title: '전체 일정', sub: `작업 ${tasks.length}개 중 ${sum.doneCount}개 끝냄`, onclick: () => nav.to('all') }), row({ icon: 'cart', title: '자재 주문', sub: due ? `2주 안에 주문할 것 ${due}건` : '언제까지 주문할지', onclick: () => nav.to('orders') }), row({ icon: 'gauge', title: '공정률', sub: prog.on ? '계획과 비교' : '일을 끝낼 때마다 쌓여', value: prog.on ? fmt.n(prog.now.actual, 1) + '%' : null, onclick: () => nav.to('progress') })]), ...settings(S)];
  }
  const taskRow = (t, { act, tip } = {}) => checkRow({ title: t.name, sub: [range(t), t.who, t.status === 'doing' && '진행 중', t.status === 'late' && '밀림', t.hold && '검측 받고 넘어가', t.weatherNote, tip && t.tip].filter(Boolean).join(' · '), checked: t.status === 'done', label: `${t.name} 끝냄`, key: t.id, cls: (t.status === 'late' ? '.late' : '') + (tip ? '.long' : ''),
    oncheck: async on => { const ok = on && await finishTask(store, tasks, t.id); if (!on) await open(t.id); if (!ok && root.isConnected) draw(); }, onclick: () => open(t.id), side: act && t.status === 'todo' && !t.record.start && btn('시작', () => startTask(store, t)) });
  const cut = (key, rows, n = 5) => { const all = ui.all.has(key) || rows.length <= n + 1; return [...(all ? rows : rows.slice(0, n)), !all && h('button.r.moreline', { type: 'button', onclick: () => { ui.all.add(key); draw(); } }, `${rows.length - n}개 더`)].filter(Boolean); };
  function week(S) {
    const td = dn(now()), mon = td - (toDate(td).getDay() + 6) % 7, sun = mon + 6, late = tasks.filter(t => t.status === 'late'), act = tasks.filter(t => t.status !== 'done' && t.status !== 'late' && dn(t.start) <= sun && dn(t.end) >= mon).sort((a, b) => a.start - b.start), doneNow = tasks.filter(t => t.status === 'done' && dn(t.end) >= mon && dn(t.end) <= sun), od = orders.filter(o => !o.started && !S.orders?.[o.key] && dn(o.order) <= sun), next = tasks.filter(t => t.status !== 'done' && dn(t.start) > sun).sort((a, b) => a.start - b.start).slice(0, 4), holds = tasks.filter(t => t.hold && t.status !== 'done' && dn(t.start) >= td && !next.includes(t)).sort((a, b) => a.start - b.start).slice(0, 3);
    return [late.length > 0 && group(`밀린 일 ${late.length}개`, cut('late', late.map(t => taskRow(t))), '끝났으면 동그라미를 누르고, 안 끝났으면 줄을 눌러 늦어진 날을 적어.'),
      group('이번 주 할 일', act.length || doneNow.length ? [...cut('week', act.map(t => taskRow(t, { act: true, tip: true })), 6), ...doneNow.map(t => taskRow(t))] : h('p.pad', dn(sum.start) > sun ? `아직 시작 전이야. ${md(sum.start)}에 '${tasks.reduce((a, b) => b.start < a.start ? b : a).name}'부터 해.` : '이번 주는 할 일이 없어. 다음 주 업체에 전화해 둬.'), act.length ? '끝내면 왼쪽 동그라미를 눌러.' : null),
      od.length > 0 && group('이번 주까지 주문', cut('od', od.map(o => row({ title: o.names.slice(0, 3).join(', ') + (o.names.length > 3 ? ` 외 ${o.names.length - 3}` : ''), value: `${md(o.order)}까지`, onclick: () => nav.to('orders') })), 4)),
      (next.length || holds.length) && group('다음에 할 일', [...next, ...holds].map(t => row({ title: t.name, sub: t.hold ? '검측' : null, value: md(t.start), onclick: () => open(t.id) })))].filter(Boolean);
  }
  function settings(S) {
    const sw = (label, key, hint) => { const c = field(label, { type: 'checkbox', value: S[key], onchange: v => set(o => { o[key] = v; }) }); return h('div.sw', c, h('small', hint)); };
    const skipped = computeSchedule(store.project, store.derived, { ignoreRecords: true, today: now() }).filter(t => S.records?.[t.id]?.skip);
    return [group('계산 조건', [row({ title: '준비 시작일', value: fixed() ? fmt.date(parse(store.project.meta.startDate)) : '아직 안 정함', onclick: pickStart }), sw('토요일도 쉬기', 'fiveDay', '안 켜면 월~토 작업. 일요일과 공휴일은 늘 쉬어'), sw('겨울 콘크리트 피하기', 'avoidWinter', '12~2월에 걸리는 콘크리트를 3월로 미뤄')]),
      skipped.length > 0 && group('뺀 작업', skipped.map(t => row({ title: t.name, control: btn('되돌리기', () => set(o => { delete o.records[t.id].skip; }), { kind: 'ghost' }) }))),
      fold(ui.open, 'src', '기간을 이렇게 잡았어', h('p', `${permitGuess(store.project, store.derived)} 기준이야. 정확한 판정은 땅 화면에서 봐. 장마 때는 하루를 0.45일, 겨울에는 0.7일로 쳐. 콘크리트는 추울수록 굳는 날을 늘려(20℃ 하루를 1로 계산). 팀 크기와 땅 사정에 따라 달라지니 업체가 말한 날수로 고쳐.`),
        h('ul.srcs', SOURCES.map(s => h('li', h('span', s.text + ' '), h('small', `${s.law}, `, s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.ref) : s.ref, s.ok ? `. ${CHECKED_AT} 확인` : '')))), h('p.mute', '선거일, 임시공휴일은 안 들어 있어. 2028년부터 공휴일은 계산한 날짜라 발표가 나면 확인해.'))].filter(Boolean);
  }

  /* ---------- 안쪽 화면 ---------- */
  function drawAll(act) {
    const wide = !narrow.matches, chart = wide && ui.view === 'gantt'; let g = null;
    const crit = h('label.only', h('input', { type: 'checkbox', checked: ui.crit, onchange: e => { ui.crit = e.target.checked; draw(); } }), '늦으면 안 되는 일만');
    const bar = h('div.bar', wide && segmented([['list', '목록'], ['gantt', '막대']], ui.view, v => { ui.view = v; draw(); }, '보기'), chart && segmented([['month', '월'], ['week', '주'], ['day', '일']], ui.zoom, v => { ui.zoom = v; scroll = null; draw(); }, '확대'), chart && btn('오늘', () => g.goto(dn(now())), { kind: 'ghost' }), chart && btn(ui.closed.size ? '모두 펼치기' : '모두 접기', () => { ui.closed = ui.closed.size ? new Set() : new Set(STAGES.map(s => s.id)); draw(); }, { kind: 'ghost' }), crit);
    if (!chart) return root.replaceChildren(innerHead(nav, '일정', '전체 일정', null, ...act), bar, listView());
    g = gantt({ tasks, orders, today: dn(now()), climate: store.project.site.climate, zoom: ui.zoom, closed: ui.closed, onlyCritical: ui.crit, selected: ui.selected, onOpen: open, onToggle: id => { ui.closed.has(id) ? ui.closed.delete(id) : ui.closed.add(id); draw(); } });
    root.replaceChildren(innerHead(nav, '일정', '전체 일정', null, ...act), bar, g, fold(ui.open, 'legend', '색과 표시 읽는 법', h('div.legend', h('span', h('i.k.crit'), '하루 늦으면 입주도 늦는 일'), h('span', h('i.k'), '여유 있는 일'), h('span', h('i.k.fl'), '늦춰도 되는 날'), h('span', h('i.k.done'), '끝낸 일'), h('span', h('i.g-hold'), '검측 받고 넘어가는 곳'), orders.length > 0 && h('span', h('i.g-order'), '자재 주문하는 날'))));
    if (scroll) { g.scrollLeft = scroll[0]; g.scrollTop = scroll[1]; } else { const t = dn(now()); if (t >= dn(sum.start) && t <= dn(sum.move)) g.goto(t); }
  }
  function listView() {
    const nowStage = tasks.find(t => t.status !== 'done')?.stage; if (!ui.lists.seen) { ui.lists.seen = true; nowStage && ui.lists.add(nowStage); }
    return h('div.rows.list', STAGES.map(s => { const ts = tasks.filter(t => t.stage === s.id && (!ui.crit || t.critical)); if (!ts.length) return null; const done = ts.filter(t => t.status === 'done').length;
      return h('details', { open: ui.lists.has(s.id), ontoggle: e => e.target.open ? ui.lists.add(s.id) : ui.lists.delete(s.id) }, h('summary.r', h('span.r-t', h('b', s.name), h('small', done === ts.length ? '다 끝냄' : done ? `${ts.length}개 중 ${done}개 끝냄` : `${ts.length}개`)), h('span.r-v', `${md(new Date(Math.min(...ts.map(t => t.start))))}부터`), icon('chev', 16)), h('div.sub', ts.map(t => taskRow(t)))); }));
  }
  function orderView(S) {
    if (!orders.length) return h('div.empty', h('p', '자재 목록이 아직 없어. 자재 화면에서 물량을 먼저 확인해.'), btn('자재로', () => ctx.go('materials'), { kind: 'primary' }));
    const td = dn(now()), toggle = (o, v) => set(s => { s.orders ||= {}; if (v) s.orders[o.key] = true; else delete s.orders[o.key]; }), isDone = o => !!S.orders?.[o.key] || o.started, todo = orders.filter(o => !isDone(o)), done = orders.filter(isDone);
    const line = o => { const d = isDone(o), left = dn(o.order) - td; return checkRow({ title: o.names.slice(0, 3).join(', ') + (o.names.length > 3 ? ` 외 ${o.names.length - 3}` : ''), sub: `${md(o.need)} ${o.taskName}에 필요 · 오는 데 ${o.lead}일`, value: d ? '주문함' : left < 0 ? badge('fail', `${md(o.order)} 지남`) : left <= 14 ? badge('warn', left ? `${left}일 남음` : '오늘까지') : `${md(o.order)}까지`, checked: d, disabled: o.started, label: `${o.names.join(', ')} 주문함`, oncheck: v => toggle(o, v), onclick: () => detail(o) }); };
    return h('div', todo.length > 0 && group('주문할 것', cut('orders', todo.map(line), 12)), done.length > 0 && fold(ui.open, 'ordered', `주문한 것 ${done.length}건`, h('div.sub', done.map(line))));
  }
  const detail = o => modal({ title: `${md(o.order)}까지 주문`, body: h('div.v-schedule.taskdlg', group('', o.names.map(n => row({ title: n }))), h('p', `${md(o.need)} ${o.taskName}에 필요해. 오는 데 ${o.lead}일에 여유 3일을 더 뺐어.`), o.where && h('p.mute', `사는 곳은 ${o.where}`)), actions: [{ label: '확인', value: true }] });

  nav = pages(['home', 'all', 'orders', 'progress'], draw); narrow.addEventListener('change', draw); draw(); const off = store.subscribe(draw);
  return () => { off(); nav.stop(); narrow.removeEventListener('change', draw); };
}
