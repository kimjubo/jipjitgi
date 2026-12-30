// 공정표 화면: 간트 / 목록 / 이번 주 / 자재 주문
import { h, icon, btn, field, badge, note, segmented, pageHead, fmt, modal, toast } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { STAGES, stageOf } from '../data/stages.js';
import { computeSchedule, summarize, orderPlan, alerts, toICS, startForGroundbreak, permitGuess, parseDay, dn, toDate, fresh, SOURCES, CHECKED_AT } from '../engine/schedule.js';
import { gantt } from '../schedule/gantt.js';
import { progressData, progressStrip, progressTab } from '../schedule/progress-view.js';
import { openTask, addTask, finishTask, startTask, STATUS } from '../schedule/task-dialog.js';
const wd = '일월화수목금토', md = d => `${d.getMonth() + 1}.${d.getDate()}(${wd[d.getDay()]})`, range = t => +t.start === +t.end ? md(t.start) : `${md(t.start)} ~ ${md(t.end)}`;

export async function mount(root, ctx) {
  const { store } = ctx, narrow = matchMedia('(max-width:700px)'); let computeBOQ = null, changeTotals = null;
  try { ({ computeBOQ } = await import('../engine/boq.js')); } catch (e) { console.warn('자재 목록 없음', e); }
  try { ({ changeTotals } = await import('../team/changes.js')); } catch (e) { console.warn('설계변경 없음', e); }
  const ui = { tab: narrow.matches ? 'week' : 'gantt', zoom: 'week', closed: new Set(), crit: false, selected: null }; let tasks = [], orders = [], sum = null, scroll = null;
  const now = () => new Date(), set = fn => store.setExt('schedule', fn, fresh()), open = async id => { ui.selected = id; draw(); await openTask(ctx, tasks, orders, id); if (root.isConnected) draw(); };

  const startF = field('준비 시작일', { type: 'date', id: 'sch-start' }), facts = h('dl.facts'), warnings = h('div.warns'), progBox = h('div'), bar = h('div.bar'), stageBox = h('div.stagebox'), foot = h('div.foot');
  const commit = () => { const v = startF.value(), cur = store.project.meta.startDate; if (!v || v === cur) return; if (parseDay(v) == null) return toast('날짜를 다시 봐', 'bad'); store.update(p => { p.meta.startDate = v; }, '공사 시작일'); };
  startF.input.addEventListener('blur', commit); startF.input.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); }); startF.input.addEventListener('change', () => { if (!startF.input.matches(':focus')) commit(); });
  let pick; startF.input.addEventListener('change', () => { clearTimeout(pick); pick = setTimeout(commit, 900); }); // 달력에서 고른 경우
  root.append(pageHead('공정표', null, btn('작업 추가', () => addTask(ctx, tasks), { icon: 'plus' }), btn('내보내기', exportFiles, { icon: 'down' })), h('div.top', h('div.startbox', startF, btn('착공일에 맞추기', fitStart, { kind: 'ghost' })), facts), progBox, warnings, bar, stageBox, foot);

  async function fitStart() {
    const f = field('땅 파고 싶은 날', { type: 'date', value: sum ? fmt.iso(sum.groundbreak) : '', hint: '설계와 신고에 걸리는 날을 거꾸로 빼서 준비 시작일을 정해' });
    if (!await modal({ title: '착공일에 맞추기', body: f, actions: [{ label: '취소', value: null }, { label: '맞추기', value: true, kind: 'primary' }] })) return;
    const s = startForGroundbreak(store.project, store.derived, f.value()); if (!s) return toast('날짜를 다시 봐', 'bad');
    store.update(p => { p.meta.startDate = s; }, '공사 시작일'); toast(s < fmt.iso(now()) ? `${fmt.date(parse(s))}에 시작했어야 해. 착공일을 늦춰` : `준비는 ${fmt.date(parse(s))}부터`, s < fmt.iso(now()) ? 'bad' : '');
  }
  const parse = s => fmt.parse(s);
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
    const old = stageBox.querySelector('.gantt'); if (old) scroll = [old.scrollLeft, old.scrollTop];
    compute(); const S = store.ext('schedule', fresh());
    if (!startF.input.matches(':focus')) startF.input.value = store.project.meta.startDate || fmt.iso(now());
    if (!tasks.length) { facts.replaceChildren(); progBox.replaceChildren(); warnings.replaceChildren(); bar.replaceChildren(); foot.replaceChildren(); stageBox.replaceChildren(note('info', '방이 하나도 없어. 평면부터 그려.'), btn('평면 설계로', () => ctx.go('plan'), { kind: 'primary' })); return; }
    const f = (k, v, s) => h('div', h('dt', k), h('dd', v), s && h('small', s));
    facts.replaceChildren(f('땅 파는 날', fmt.date(sum.groundbreak)), f('사용승인', fmt.date(sum.approval), `공사 ${Math.round(sum.buildDays / 30.4 * 10) / 10}개월`), f('입주', fmt.date(sum.move), sum.slip > 0 ? `처음보다 ${sum.slip}일 늦음` : sum.slip < 0 ? `처음보다 ${-sum.slip}일 빠름` : sum.doneCount ? '계획대로' : null), f('완료', `${sum.doneCount}/${tasks.length}`));
    warnings.replaceChildren(...alerts(tasks).map(a => note(a.kind, a.text, a.fix === 'winter' && !S.avoidWinter && h('div', btn('겨울 콘크리트 피하기', () => { set(o => { o.avoidWinter = true; }); toast('콘크리트를 3월 이후로 미뤘어'); })))));
    let change = null; try { change = changeTotals?.(store.ext('changes', { list: [] })); } catch (e) { console.warn(e); }
    const prog = progressData({ tasks, records: S.records, today: now(), fixed: parseDay(store.project.meta.startDate) != null, change }); if (!prog.on && ui.tab === 'progress') ui.tab = narrow.matches ? 'week' : 'gantt';
    progBox.replaceChildren(progressStrip(prog, { onOpen: open, onMore: ui.tab !== 'progress' && (() => { ui.tab = 'progress'; draw(); }) }));
    const due = orders.filter(o => !o.started && !S.orders[o.key] && dn(o.order) <= dn(now()) + 14).length;
    bar.replaceChildren(segmented([...(narrow.matches ? [] : [['gantt', '간트']]), ['week', '이번 주'], ['list', '목록'], ['orders', `자재 주문${due ? ` ${due}` : ''}`], ...(prog.on ? [['progress', '공정률']] : [])], ui.tab, v => { ui.tab = v; draw(); }, '보기'),
      ...(ui.tab === 'gantt' ? [segmented([['month', '월'], ['week', '주'], ['day', '일']], ui.zoom, v => { ui.zoom = v; scroll = null; draw(); }, '확대'), btn('오늘', () => stageBox.querySelector('.gantt')?.goto(dn(now())), { kind: 'ghost' }), btn(ui.closed.size ? '모두 펼치기' : '모두 접기', () => { ui.closed = ui.closed.size ? new Set() : new Set(STAGES.map(s => s.id)); draw(); }, { kind: 'ghost' })] : []),
      ...(['gantt', 'list'].includes(ui.tab) ? [h('label.only', h('input', { type: 'checkbox', checked: ui.crit, onchange: e => { ui.crit = e.target.checked; draw(); } }), '주공정만')] : []));
    if (ui.tab === 'gantt') drawGantt(); else stageBox.replaceChildren(({ week: weekView, list: listView, orders: orderView, progress: () => progressTab(prog) })[ui.tab](S)); drawFoot(S);
  }
  function drawGantt() {
    const g = gantt({ tasks, orders, today: dn(now()), climate: store.project.site.climate, zoom: ui.zoom, closed: ui.closed, onlyCritical: ui.crit, selected: ui.selected, onOpen: open, onToggle: id => { ui.closed.has(id) ? ui.closed.delete(id) : ui.closed.add(id); draw(); } });
    stageBox.replaceChildren(h('div.legend', h('span', h('i.k.crit'), '주공정(하루 늦으면 입주도 늦음)'), h('span', h('i.k'), '여유 있는 일'), h('span', h('i.k.fl'), '늦춰도 되는 날'), h('span', h('i.k.done'), '완료'), h('span', h('i.g-hold'), '멈춤점(검측)'), orders.length > 0 && h('span', h('i.g-order'), '자재 주문')), g);
    if (scroll) { g.scrollLeft = scroll[0]; g.scrollTop = scroll[1]; } else { const t = dn(now()); if (t >= dn(sum.start) && t <= dn(sum.move)) g.goto(t); }
  }
  const quick = t => t.status === 'done' ? null : h('div.quick', t.status === 'todo' && !t.record.start && btn('시작', () => startTask(store, t)), btn('완료', () => finishTask(store, tasks, t.id), { kind: 'primary' }));
  const item = (t, act) => h('li.task' + (t.critical && t.status !== 'done' ? '.crit' : '') + (t.status === 'done' ? '.done' : ''), h('button.tname', { type: 'button', onclick: () => open(t.id) }, h('b', t.name, t.hold && h('i.g-hold', { title: '멈춤점' })), h('span', `${range(t)} · ${t.who}`), t.weatherNote && h('span.wx', t.weatherNote)), t.status !== 'todo' && badge(...STATUS[t.status]), act && quick(t));
  function weekView(S) {
    const td = dn(now()), mon = td - (toDate(td).getDay() + 6) % 7, sun = mon + 6, late = tasks.filter(t => t.status === 'late'), act = tasks.filter(t => t.status !== 'done' && t.status !== 'late' && dn(t.start) <= sun && dn(t.end) >= mon).sort((a, b) => a.start - b.start), doneNow = tasks.filter(t => t.status === 'done' && dn(t.end) >= mon && dn(t.end) <= sun), od = orders.filter(o => !o.started && !S.orders[o.key] && dn(o.order) <= sun), next = tasks.filter(t => t.status !== 'done' && dn(t.start) > sun).sort((a, b) => a.start - b.start).slice(0, 5), holds = tasks.filter(t => t.hold && t.status !== 'done' && dn(t.start) >= td).sort((a, b) => a.start - b.start).slice(0, 3);
    const sec = (title, kids) => h('section', h('h2', title), kids);
    return h('div.week', h('div', late.length > 0 && sec('밀린 일', h('ul.tasks', late.slice(0, 8).map(t => item(t, true)))), sec(`이번 주 ${md(toDate(mon))} ~ ${md(toDate(sun))}`, act.length ? h('ul.tasks', act.map(t => h('li.wrap', h('ul', item(t, true)), t.tip && h('p.tip', t.tip)))) : h('p.mute', dn(sum.start) > sun ? `아직 시작 전. ${md(sum.start)}에 '${tasks.reduce((a, b) => b.start < a.start ? b : a).name}'부터 해.` : '이번 주는 할 일이 없어. 다음 주 업체에 전화해 둬.')), doneNow.length > 0 && sec('이번 주에 끝낸 일', h('ul.tasks', doneNow.map(t => item(t))))),
      h('aside', od.length > 0 && sec('이번 주까지 주문', h('ul.plain', od.slice(0, 6).map(o => h('li', h('b', md(o.order)), h('span', o.names.slice(0, 3).join(', ') + (o.names.length > 3 ? ` 외 ${o.names.length - 3}` : ''))))), ), od.length > 6 && btn(`${od.length - 6}건 더`, () => { ui.tab = 'orders'; draw(); }), sec('다음 할 일', h('ul.plain', next.map(t => h('li', h('b', md(t.start)), h('span', t.name))))), holds.length > 0 && sec('다가오는 검측', h('ul.plain', holds.map(t => h('li', h('b', md(t.start)), h('button.lnk', { type: 'button', onclick: () => open(t.id) }, t.name)))))));
  }
  function listView() {
    return h('div.list', STAGES.map(s => { const ts = tasks.filter(t => t.stage === s.id && (!ui.crit || t.critical)); if (!ts.length) return null; const done = ts.filter(t => t.status === 'done').length, key = 'L' + s.id;
      return h('details', { open: !ui.closed.has(key), ontoggle: e => e.target.open ? ui.closed.delete(key) : ui.closed.add(key) }, h('summary', icon('right', 18), h('b', s.name), h('span', `${done}/${ts.length}`), h('span.when', `${md(new Date(Math.min(...ts.map(t => t.start))))}부터`)), h('ul.tasks', ts.map(t => item(t)))); }));
  }
  function orderView(S) {
    if (!orders.length) return h('div', note('info', '자재 목록이 아직 없어. 자재 구매 화면에서 물량을 먼저 확인해.'), btn('자재 구매로', () => ctx.go('materials')));
    const td = dn(now()), toggle = (o, v) => set(s => { s.orders ||= {}; if (v) s.orders[o.key] = true; else delete s.orders[o.key]; });
    return h('div', h('p.mute', '도착까지 걸리는 날과 여유 3일을 거꾸로 뺀 날이야. 공정이 밀리면 같이 밀려.'), h('ul.orders', orders.map((o, i) => { const done = !!S.orders[o.key] || o.started, left = dn(o.order) - td, id = 'ord' + i;
      return h('li' + (done ? '.done' : ''), h('input', { type: 'checkbox', id, checked: done, disabled: o.started, onchange: e => toggle(o, e.target.checked) }), h('label', { htmlFor: id }, h('b', `${md(o.order)}까지`), h('span', o.names.join(', ')), h('small', `도착 ${o.lead}일 · ${md(o.need)} ${o.taskName}에 필요${o.where ? ' · ' + o.where : ''}`)), done ? badge('ok', '주문함') : left < 0 ? badge('fail', '늦음') : left <= 14 ? badge('warn', left ? `${left}일 남음` : '오늘') : null); })));
  }
  function drawFoot(S) {
    const chk = (label, key, hint) => { const c = field(label, { type: 'checkbox', value: S[key], onchange: v => set(o => { o[key] = v; }) }); return h('div', c, h('small', hint)); }, all = computeSchedule(store.project, store.derived, { ignoreRecords: true, today: now() }), skipped = all.filter(t => S.records[t.id]?.skip);
    foot.replaceChildren(h('div.opts', chk('토요일도 쉬기', 'fiveDay', '기본은 월~토 작업, 일요일과 공휴일은 쉼'), chk('겨울 콘크리트 피하기', 'avoidWinter', '12~2월에 걸리는 콘크리트를 3월로 미뤄')),
      skipped.length > 0 ? h('div', h('h3', '뺀 작업'), h('div.row', skipped.map(t => btn(t.name + ' 되돌리기', () => set(o => { delete o.records[t.id].skip; }), { icon: 'undo' })))) : '',
      h('details.src', h('summary', '기간을 이렇게 잡았어'), h('p', `${permitGuess(store.project, store.derived)} 기준이야. 정확한 판정은 땅·법규 화면에서 봐. 장마 때는 하루를 0.45일, 겨울에는 0.7일로 쳐. 콘크리트는 추울수록 굳는 날을 늘려(20℃ 하루를 1로 계산). 팀 크기와 땅 사정에 따라 달라지니 업체가 말한 날수로 고쳐.`),
        h('ul', SOURCES.map(s => h('li', h('span', s.text + ' '), h('small', `${s.law}, `, s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.ref) : s.ref, s.ok ? `. ${CHECKED_AT} 확인` : '')))), h('p.mute', '선거일, 임시공휴일은 안 들어 있어. 2028년부터 공휴일은 계산한 날짜라 발표가 나면 확인해.')));
  }
  const onW = () => { if (narrow.matches && ui.tab === 'gantt') ui.tab = 'week'; draw(); }; narrow.addEventListener('change', onW);
  draw(); const off = store.subscribe(draw);
  return () => { off(); clearTimeout(pick); narrow.removeEventListener('change', onW); };
}
