// 하루 일지: 사진과 한 일부터, 나머지는 줄을 눌러 적는다. past()는 달력·목록·검색
import { h, icon, btn, field, segmented, toast, confirmBox, fmt, modal, group, row } from '../core/ui.js';
import { uid } from '../core/model.js';
import { WEATHER, KINDS, TRADES } from './data.js';
import { WD, monthOf, dayLabel, shift, shiftMonth, lastDay, hasDay, heads, pay, searchDays } from './calc.js';
import { fill, photoStrip, localNote, datalist, chip } from './parts.js';
import { shotState } from './hidden.js';
const isDay = iso => /^\d{4}-\d\d-\d\d$/.test(iso), crewN = d => (d.crew || []).reduce((s, c) => s + heads(c), 0);
const openDay = (L, iso) => { L.auto.flush(); L.ui.date = iso; L.ui.month = monthOf(iso); L.tab('day'); };

export function diary(L) {
  const ui = L.ui, el = h('div.diary'), rows = h('div'), today = () => fmt.iso(new Date()), day = () => L.log.days[ui.date] || {};
  const at = date => fn => L.set(o => { const d = o.days[date] ||= {}; fn(d); if (!hasDay(d)) delete o.days[date]; }); // 늦게 저장돼도 원래 날짜에
  const goDate = iso => { if (!isDay(iso)) return; L.auto.flush(); ui.date = iso; ui.month = monthOf(iso); draw(); };
  const area = (label, key, ph, n = 3) => { const date = ui.date, f = field(label, { type: 'textarea', value: day()[key] || '', placeholder: ph, rows: n }); f.classList.add('area'); return L.auto.live(f, v => at(date)(x => { x[key] = v.trim(); })); };

  function draw() {
    const date = ui.date, now = date === today(), pick = h('input', { type: 'date', id: 'log-date', value: date, 'aria-label': '날짜 고르기', onchange: e => goDate(e.target.value), onclick: e => { try { e.target.showPicker?.(); } catch { /* 이미 열림 */ } } });
    fill(el, h('header.dayhead', btn('', () => goDate(shift(date, -1)), { icon: 'left', title: '하루 전' }), h('label.daypick', h('h2', now ? '오늘' : dayLabel(date)), h('span', now ? dayLabel(date) : `${date.slice(0, 4)}년`), pick), btn('', () => goDate(shift(date, 1)), { icon: 'right', title: '하루 뒤' }), !now && btn('오늘로', () => goDate(today()), { kind: 'ghost' })),
      date > today() && h('p.mute', '아직 안 온 날이야. 예정으로 적어 둬도 돼.'),
      h('section.shoot', photoStrip(L, m => m.date === date, { date }, { label: now ? '오늘 사진 넣기' : '사진 넣기', after: drawRows })), h('section', area(now ? '오늘 한 일' : '한 일', 'work', '한 줄이면 돼. 예: 안방 북쪽 벽 철근 배근 끝, 감리자 확인 받음', 3), L.saved), rows, localNote(L));
    drawRows();
  }
  function drawRows() {
    const d = day(), date = ui.date, g = L.log, t = g.tbm[date]?.done, one = s => (s || '').split('\n')[0].slice(0, 30), left = shotState(L).filter(s => s.st === 'todo').length, open = g.issues.filter(i => i.status !== 'done').length, n = Object.keys(g.days).length, photos = Object.values(g.photos), fresh = photos.filter(m => (m.at || 0) > (g.backupAt || 0)).length, mine = g.issues.filter(x => x.date === date && x.status !== 'done').length;
    const r = (icon, title, value, onclick, sub) => row({ icon, title, sub, value, onclick });
    fill(rows, group('더 적기', [r('people', '온 사람', d.crew?.length ? `${crewN(d)}명` : '', () => sheet('온 사람', crewBox(at(date)), true)), r('hammer', '한 공정', d.tasks?.length ? d.tasks.map(x => x.name).slice(0, 2).join(', ') + (d.tasks.length > 2 ? ` 외 ${d.tasks.length - 2}` : '') : '', () => sheet('한 공정', taskPick(at(date)))), r('sun', '날씨', [d.weather, d.min && `최저 ${d.min}도`, d.max && `최고 ${d.max}도`].filter(Boolean).join(', '), () => sheet('날씨', weather())),
      r('cart', '들어온 자재', d.mats?.length ? `${d.mats.length}가지` : '', () => sheet('들어온 자재', matBox(at(date)), true)), r('warn', '문제', one(d.trouble) || (mine ? `${mine}건` : ''), trouble), r('cal', '내일 할 일', one(d.next), () => sheet('내일 할 일', area('내일 할 일', 'next', '전화할 곳, 올 사람, 받을 자재', 4))), r('check', '안전 점검', t ? '했어' : '', () => L.tab('safety'), t ? null : '일 시작 전에 10분')]),
      group('모아 보기', [r('book', '지난 기록', n ? `${n}일` : '', () => L.tab('past'), '달력, 목록, 찾기'), r('eye', '덮기 전 사진', left ? `${left}장 남음` : '다 찍었어', () => L.tab('shots'), '묻히기 전에 꼭 찍을 25장'), r('warn', '문제·하자', open ? `${open}건` : '', () => L.tab('issues'), '누가 언제까지 고치나'), r('won', '인건비', '', () => L.tab('labor'), '달마다 합계와 신고 기한'), r('folder', '사진 보관', photos.length ? `${photos.length}장` : '', () => L.tab('store'), fresh ? `백업 안 한 사진 ${fresh}장` : '백업과 되살리기'), r('sheet', '이야기책', '', () => L.tab('story'), '기록을 책 한 권으로')]),
      hasDay(d) && btn('이 날 글 지우기', async () => { if (await confirmBox('일지 지우기', `${dayLabel(date)} 글과 인원, 자재를 지워. 사진과 안전 점검 기록은 남아.`, '지우기')) { L.auto.flush(); L.set(o => { delete o.days[date]; }); draw(); toast('지웠어'); } }, { icon: 'trash', kind: 'ghost' }));
  }
  /** 적는 창. 쓰는 대로 저장되니 단추는 완료 하나 */
  async function sheet(title, body, wide) { await modal({ title, wide, body: h('div.v-log.dlg', body), actions: [{ label: '완료', value: null, kind: 'primary' }] }); L.auto.flush(); if (el.isConnected) drawRows(); }
  function weather() {
    const date = ui.date, put = at(date), box = h('div.chips'), draw = () => fill(box, ...WEATHER.map(w => chip(w, day().weather === w, () => { put(x => { x.weather = x.weather === w ? '' : w; }); draw(); }))); draw();
    const temp = (label, key) => L.auto.live(field(label, { type: 'number', value: day()[key] ?? '', suffix: '도', min: -40, max: 50, step: .5 }), v => put(x => { x[key] = v; })); return h('div.dlg', box, h('div.form', temp('최저', 'min'), temp('최고', 'max')));
  }
  async function trouble() {
    const date = ui.date, n = L.log.issues.filter(x => x.date === date && x.status !== 'done').length;
    const v = await modal({ title: '문제', body: h('div.v-log.dlg', area('막힌 일, 잘못된 일', 'trouble', '없으면 비워 둬', 4), n > 0 && h('p.mute', `이 날 생긴 문제 ${n}건이 목록에 있어.`), h('p.mute', '누가 언제까지 고칠지 정하려면 문제 목록에 올려.')), actions: [{ label: '문제 목록에 올리기', value: 'up' }, { label: '완료', value: null, kind: 'primary' }] });
    L.auto.flush(); if (!el.isConnected) return; drawRows(); if (v === 'up') { const t = (day().trouble || '').trim(); L.newIssue({ title: t.split('\n')[0].slice(0, 60), note: t, date }, drawRows); }
  }
  function taskPick(put) {
    const box = h('div.taskpick'), D = fmt.parse(ui.date), planned = L.tasks().filter(t => t.start <= D && t.end >= D && t.status !== 'done');
    const draw = () => { const on = day().tasks || [], ids = on.map(t => t.id), toggle = t => { put(x => { const l = x.tasks ||= [], i = l.findIndex(y => y.id === t.id); if (i >= 0) l.splice(i, 1); else l.push({ id: t.id, name: t.name, stage: t.stage }); }); draw(); };
      const shown = [...on, ...planned.filter(t => !ids.includes(t.id))].slice(0, 12), rest = L.tasks().filter(t => !shown.some(s => s.id === t.id));
      fill(box, shown.length ? h('p.mute', '오늘 한 공정을 눌러. 일정에서 이 날에 잡힌 일이야.') : h('p.mute', '이 날 잡힌 공정이 없어. 아래에서 골라.'), h('div.chips', shown.map(t => chip(t.name, ids.includes(t.id), () => toggle(t))), rest.length > 0 && h('select.more', { 'aria-label': '다른 공정 추가', onchange: e => { const t = rest.find(x => x.id === e.target.value); if (t) toggle(t); } }, h('option', { value: '' }, '다른 공정 추가'), rest.map(t => h('option', { value: t.id }, t.name))))); };
    draw(); return box;
  }
  const known = () => Object.values(L.log.days).flatMap(d => d.crew || []);
  function crewBox(put) {
    const rows = h('div.rows'), sum = h('p.sum'), live = L.auto.live, edit = (id, k, v) => put(x => { const c = x.crew?.find(c => c.id === id); if (c) c[k] = v; });
    const total = () => { const l = day().crew || []; fill(sum, l.length ? `모두 ${l.reduce((s, c) => s + heads(c), 0)}명, 인건비 ${fmt.won(l.reduce((s, c) => s + pay(c), 0))}` : ''); };
    const draw = () => { const l = day().crew || []; fill(rows, ...l.map(c => {
      const amt = h('output.amt'), re = () => { const n = day().crew?.find(x => x.id === c.id) || c; amt.textContent = n.kind === 'family' ? '품값 없음' : fmt.won(pay(n)); total(); }, f = (label, k, o = {}) => { const e = field(label, { value: c[k] ?? '', ...o }); e.classList.add('f-' + k); return live(e, v => { edit(c.id, k, v); re(); }); };
      const nameF = f(c.kind === 'firm' ? '업체 이름' : '이름', 'name', { list: 'log-names', autocomplete: 'off' });
      nameF.input.addEventListener('change', () => { const p = known().filter(x => x.name === nameF.input.value.trim() && x.id !== c.id && x.wage).pop(); const me = day().crew?.find(x => x.id === c.id); if (p && me && !me.wage) { edit(c.id, 'wage', p.wage); edit(c.id, 'trade', me.trade || p.trade); draw(); } });
      const row = h('div.crew', field('구분', { value: c.kind, options: KINDS, onchange: v => { L.auto.flush(); edit(c.id, 'kind', v); draw(); } }), nameF, f('직종', 'trade', { list: 'log-trades', autocomplete: 'off' }), c.kind !== 'daily' && f('인원', 'n', { type: 'number', min: 1, step: 1, suffix: '명' }),
        f('공수', 'unit', { options: [['0.5', '반나절(0.5)'], ['1', '하루(1)'], ['1.5', '연장(1.5)'], ['2', '이틀 치(2)']] }), c.kind !== 'family' && f('일당', 'wage', { type: 'number', min: 0, step: 10000, suffix: '원' }), h('div.end', amt, btn('', () => { L.auto.flush(); put(x => { x.crew = x.crew.filter(y => y.id !== c.id); }); draw(); }, { icon: 'x', kind: 'ghost', title: '이 사람 빼기' }))); re(); return row; }));
      total(); };
    const add = list => { L.auto.flush(); put(x => { (x.crew ||= []).push(...list); }); draw(); };
    const copy = () => { const prev = Object.entries(L.log.days).filter(([k, v]) => k < ui.date && v.crew?.length).sort((a, b) => a[0] < b[0] ? 1 : -1)[0]; if (!prev) return toast('앞에 적은 사람이 없어', 'bad'); add(prev[1].crew.map(c => ({ ...c, id: uid('c') }))); toast(`${dayLabel(prev[0])} 사람을 가져왔어`); };
    draw(); return h('div.dlg', datalist('log-names', known().map(c => c.name).filter(Boolean)), datalist('log-trades', TRADES), rows, sum, h('div.row', btn('사람 추가', () => add([{ id: uid('c'), kind: 'daily', name: '', trade: '', unit: '1', wage: '', n: 1 }]), { icon: 'plus' }), btn('지난번 사람 그대로', copy, { icon: 'copy' })));
  }
  function matBox(put) {
    const rows = h('div.rows'), live = L.auto.live, edit = (id, k, v) => put(x => { const m = x.mats?.find(m => m.id === id); if (m) m[k] = v; });
    const draw = () => { fill(rows, ...(day().mats || []).map(m => { const f = (label, k, o = {}) => { const e = field(label, { value: m[k] ?? '', ...o }); e.classList.add('f-' + k); return live(e, v => edit(m.id, k, v)); };
      return h('div.mat', f('자재', 'name', { list: 'log-mats', autocomplete: 'off' }), f('수량', 'qty', { placeholder: '예: 30장' }), f('받은 곳', 'from', { autocomplete: 'off' }), field('수량·규격 확인', { type: 'checkbox', value: m.ok, onchange: v => edit(m.id, 'ok', v) }), btn('', () => { L.auto.flush(); put(x => { x.mats = x.mats.filter(y => y.id !== m.id); }); draw(); }, { icon: 'x', kind: 'ghost', title: '이 자재 빼기' })); })); };
    draw(); return h('div.dlg', datalist('log-mats', L.matNames()), rows, h('div.row', btn('자재 추가', () => { L.auto.flush(); put(x => { (x.mats ||= []).push({ id: uid('m'), name: '', qty: '', from: '', ok: false }); }); draw(); }, { icon: 'plus' }), h('span.mute', '거래명세서도 사진으로 남겨')));
  }
  draw(); return el;
}

/** 지난 기록: 달력 / 목록 / 찾기 */
export function past(L) {
  const ui = L.ui, list = h('div.list'), today = () => fmt.iso(new Date()); let q = '';
  const count = iso => L.photosOn(iso).length, summary = (iso, d) => [d.weather, d.crew?.length && `${crewN(d)}명`, count(iso) && `사진 ${count(iso)}장`, d.trouble && '문제 있음'].filter(Boolean).join(' · ');
  const search = h('input', { type: 'search', id: 'log-q', placeholder: '작업, 사람, 자재, 사진 설명', 'aria-label': '일지에서 찾기', oninput: () => { q = search.value; drawList(); } }), tabs = h('div'), drawTabs = () => fill(tabs, segmented([['cal', '달력'], ['list', '목록']], ui.side, v => { ui.side = v; q = search.value = ''; drawTabs(); drawList(); }, '보기'));
  function drawList() {
    const find = q.trim(); if (!find && ui.side === 'cal') return fill(list, calendar()); const rows = searchDays(L.log, find);
    fill(list, h('p.mute.count', find ? `${rows.length}일 찾음` : `일지 ${rows.length}일`), rows.length > 0 && h('div.rows', rows.slice(0, 300).map(([iso, d]) => row({ title: `${iso.slice(0, 4)}. ${dayLabel(iso)}`, sub: [d.work || d.tasks?.map(t => t.name).join(', ') || d.trouble || '사진만 있음', summary(iso, d)].filter(Boolean).join(' · '), onclick: () => openDay(L, iso) }))));
  }
  function calendar() {
    const ym = ui.month, first = fmt.parse(ym + '-01').getDay(), n = lastDay(ym), move = k => { ui.month = shiftMonth(ym, k); drawList(); };
    return h('div.cal', h('div.calhead', btn('', () => move(-1), { icon: 'left', kind: 'ghost', title: '지난달' }), h('b', ym.replace('-', '년 ').replace(/ 0?/, ' ') + '월'), btn('', () => move(1), { icon: 'right', kind: 'ghost', title: '다음 달' })),
      h('div.calgrid', [...WD].map(w => h('span.wd', w)), Array.from({ length: first }, () => h('span')), Array.from({ length: n }, (_, i) => { const iso = `${ym}-${String(i + 1).padStart(2, '0')}`, d = L.log.days[iso], has = hasDay(d), ph = count(iso), tr = d?.trouble || L.log.issues.some(x => x.date === iso && x.status !== 'done');
        return h('button.d' + (has ? '.has' : '') + (iso === today() ? '.today' : ''), { type: 'button', 'aria-current': iso === ui.date ? 'date' : null, 'aria-label': `${dayLabel(iso)}${has ? ', 일지 있음' : ''}${ph ? `, 사진 ${ph}장` : ''}${tr ? ', 문제 있음' : ''}`, onclick: () => openDay(L, iso) }, String(i + 1), h('i', ph > 0 && h('u.p'), tr && h('u.t'))); })),
      h('p.key', h('span', h('i.kd'), '쓴 날'), h('span', h('u.p'), '사진'), h('span', h('u.t'), '문제')));
  }

  drawTabs(); drawList(); return h('div.past', h('div.find', icon('search', 18), search), tabs, list);
}
