// 하루 일지 쓰기 + 달력·목록·검색
import { h, icon, btn, field, segmented, toast, confirmBox, fmt, badge } from '../core/ui.js';
import { uid } from '../core/model.js';
import { WEATHER, KINDS, TRADES } from './data.js';
import { WD, monthOf, dayLabel, shift, shiftMonth, lastDay, hasDay, heads, pay, searchDays } from './calc.js';
import { fill, photoStrip, localNote, datalist, chip } from './parts.js';

export function diary(L) {
  const ui = L.ui, side = h('aside.side'), page = h('div.page'), el = h('div.diary' + (ui.sideOpen ? '.sideopen' : ''), side, page), today = () => fmt.iso(new Date()); let q = '';
  const day = () => L.log.days[ui.date] || {}, date0 = () => ui.date;
  const mut = fn => { const date = ui.date; L.set(o => { const d = o.days[date] ||= {}; fn(d); if (!hasDay(d)) delete o.days[date]; }); };
  const at = date => fn => L.set(o => { const d = o.days[date] ||= {}; fn(d); if (!hasDay(d)) delete o.days[date]; }); // 늦게 저장돼도 원래 날짜에
  const goDate = iso => { if (!/^\d{4}-\d\d-\d\d$/.test(iso)) return; L.auto.flush(); ui.date = iso; ui.month = monthOf(iso); ui.sideOpen = false; el.classList.remove('sideopen'); drawSide(); drawPage(); };

  /* ---------- 달력·목록 ---------- */
  function drawSide() {
    const list = h('div.list'), search = h('input', { type: 'search', id: 'log-q', value: q, placeholder: '작업, 사람, 자재, 사진 설명', 'aria-label': '일지에서 찾기' });
    search.addEventListener('input', () => { q = search.value; drawList(); });
    const drawList = () => { const find = q.trim(); if (!find && ui.side === 'cal') { fill(list, calendar()); return; }
      const rows = searchDays(L.log, find); fill(list, h('p.mute.count', find ? `${rows.length}일 찾음` : `일지 ${rows.length}일`), h('ul.days', rows.slice(0, 300).map(([iso, d]) => h('li', h('button', { type: 'button', 'aria-current': iso === ui.date ? 'date' : null, onclick: () => goDate(iso) }, h('b', `${iso.slice(0, 4)}. ${dayLabel(iso)}`), h('span', d.work || d.tasks?.map(t => t.name).join(', ') || d.trouble || '사진만 있음'), h('small', summary(iso, d))))))); };
    fill(side, h('div.sidetop', segmented([['cal', '달력'], ['list', '목록']], ui.side, v => { ui.side = v; q = ''; drawSide(); }), h('div.find', icon('search', 18), search)), list); drawList();
  }
  const summary = (iso, d) => [d.weather, d.crew?.length && `${d.crew.reduce((s, c) => s + heads(c), 0)}명`, count(iso) && `사진 ${count(iso)}장`, d.trouble && '문제 있음'].filter(Boolean).join(' · ');
  const count = iso => L.photosOn(iso).length;
  function calendar() {
    const ym = ui.month, first = fmt.parse(ym + '-01').getDay(), n = lastDay(ym), move = k => { ui.month = shiftMonth(ym, k); drawSide(); };
    return h('div.cal', h('div.calhead', btn('', () => move(-1), { icon: 'left', kind: 'ghost', title: '지난달' }), h('b', ym.replace('-', '년 ').replace(/ 0?/, ' ') + '월'), btn('', () => move(1), { icon: 'right', kind: 'ghost', title: '다음 달' })),
      h('div.calgrid', [...WD].map(w => h('span.wd', w)), Array.from({ length: first }, () => h('span')), Array.from({ length: n }, (_, i) => { const iso = `${ym}-${String(i + 1).padStart(2, '0')}`, d = L.log.days[iso], has = hasDay(d), ph = count(iso), tr = d?.trouble || L.log.issues.some(x => x.date === iso && x.status !== 'done');
        return h('button.d' + (has ? '.has' : '') + (iso === today() ? '.today' : ''), { type: 'button', 'aria-current': iso === ui.date ? 'date' : null, 'aria-label': `${dayLabel(iso)}${has ? ', 일지 있음' : ''}${ph ? `, 사진 ${ph}장` : ''}${tr ? ', 문제 있음' : ''}`, onclick: () => goDate(iso) }, String(i + 1), h('i', ph > 0 && h('u.p'), tr && h('u.t'))); })),
      h('p.key', h('span', h('i.kd'), '쓴 날'), h('span', h('u.p'), '사진'), h('span', h('u.t'), '문제')));
  }

  /* ---------- 하루 ---------- */
  function drawPage() {
    const date = date0(), d = day(), put = at(date), live = L.auto.live, sec = (title, ...kids) => h('section', h('h2', title), kids);
    const pick = h('input', { type: 'date', id: 'log-date', value: date, 'aria-label': '날짜 고르기', onchange: e => goDate(e.target.value) });
    const area = (label, key, ph, rows = 3) => { const f = field(label, { type: 'textarea', value: d[key] || '', placeholder: ph, rows }); f.classList.add('area'); return live(f, v => put(x => { x[key] = v.trim(); })); };
    const temp = (label, key) => live(field(label, { type: 'number', value: d[key] ?? '', suffix: '도', min: -40, max: 50, step: .5 }), v => put(x => { x[key] = v; }));
    const wx = h('div.chips'), drawWx = () => fill(wx, ...WEATHER.map(w => chip(w, day().weather === w, () => { put(x => { x.weather = x.weather === w ? '' : w; }); drawWx(); }))); drawWx();
    fill(page, 
      h('header.dayhead', btn('', () => goDate(shift(date, -1)), { icon: 'left', kind: 'ghost', title: '하루 전' }), h('h2', `${date.slice(0, 4)}년 ${dayLabel(date)}`), btn('', () => goDate(shift(date, 1)), { icon: 'right', kind: 'ghost', title: '하루 뒤' }), date !== today() && btn('오늘', () => goDate(today())), h('div.picker', pick), btn('달력', () => { ui.sideOpen = el.classList.toggle('sideopen'); }, { icon: 'cal' })),
      date > today() && h('p.mute', '아직 안 온 날이야. 예정으로 적어둬도 돼.'),
      h('div.wx', wx, temp('최저', 'min'), temp('최고', 'max')), safetyLine(date),
      sec('한 일', taskPick(put), area('작업 내용', 'work', '예: 안방 북쪽 벽 철근 배근 끝. 감리자 확인 받음.', 4)), crewBox(put), matBox(put),
      sec('문제', area('막힌 일, 잘못된 일', 'trouble', '없으면 비워둬', 2), h('div.row', btn('문제 목록에 올리기', () => { L.auto.flush(); const t = (day().trouble || '').trim(); L.newIssue({ title: t.split('\n')[0].slice(0, 60), note: t, date }, drawPage); }, { icon: 'warn' }), openIssues(date))),
      sec('사진', photoStrip(L, m => m.date === date, { date }, { after: drawSide }), localNote(L)), h('section', area('내일 할 일', 'next', '전화할 곳, 올 사람, 받을 자재', 2)),
      h('div.dayfoot', L.saved, hasDay(d) && btn('이 날 글 지우기', async () => { if (await confirmBox('일지 지우기', `${dayLabel(date)} 글과 인원, 자재를 지워. 사진과 안전 점검 기록은 남아.`, '지우기')) { L.set(o => { delete o.days[date]; }); drawSide(); drawPage(); toast('지웠어'); } }, { icon: 'trash', kind: 'ghost' })));
  }
  const openIssues = date => { const n = L.log.issues.filter(x => x.date === date && x.status !== 'done').length; return n > 0 && h('button.lnk', { type: 'button', onclick: () => L.tab('issues') }, `이 날 생긴 문제 ${n}건`); };
  const safetyLine = date => { const t = L.log.tbm[date], ok = t?.done; return h('div.safeline', badge(ok ? 'ok' : 'warn', ok ? '안전 점검 끝' : '안전 점검 전'), h('button.lnk', { type: 'button', onclick: () => L.tab('safety') }, ok ? '기록 보기' : '일 시작 전에 10분 점검')); };
  function taskPick(put) {
    const box = h('div.taskpick'), D = fmt.parse(ui.date), planned = L.tasks().filter(t => t.start <= D && t.end >= D && t.status !== 'done');
    const draw = () => { const on = day().tasks || [], ids = on.map(t => t.id), toggle = t => { put(x => { const l = x.tasks ||= [], i = l.findIndex(y => y.id === t.id); if (i >= 0) l.splice(i, 1); else l.push({ id: t.id, name: t.name, stage: t.stage }); }); draw(); };
      const shown = [...on, ...planned.filter(t => !ids.includes(t.id))].slice(0, 12), rest = L.tasks().filter(t => !shown.some(s => s.id === t.id));
      fill(box, shown.length ? h('p.mute', '오늘 한 공정을 눌러. 공정표에서 이 날에 잡힌 일이야.') : h('p.mute', '이 날 잡힌 공정이 없어. 아래에서 골라.'), h('div.chips', shown.map(t => chip(t.name, ids.includes(t.id), () => toggle(t))), rest.length > 0 && h('select.more', { 'aria-label': '다른 공정 추가', onchange: e => { const t = rest.find(x => x.id === e.target.value); if (t) toggle(t); } }, h('option', { value: '' }, '다른 공정 추가'), rest.map(t => h('option', { value: t.id }, t.name))))); };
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
    draw(); return h('section', h('h2', '온 사람'), datalist('log-names', known().map(c => c.name).filter(Boolean)), datalist('log-trades', TRADES), rows, sum, h('div.row', btn('사람 추가', () => add([{ id: uid('c'), kind: 'daily', name: '', trade: '', unit: '1', wage: '', n: 1 }]), { icon: 'plus' }), btn('지난번 사람 그대로', copy, { icon: 'copy' })));
  }
  function matBox(put) {
    const rows = h('div.rows'), live = L.auto.live, edit = (id, k, v) => put(x => { const m = x.mats?.find(m => m.id === id); if (m) m[k] = v; });
    const draw = () => { fill(rows, ...(day().mats || []).map(m => { const f = (label, k, o = {}) => { const e = field(label, { value: m[k] ?? '', ...o }); e.classList.add('f-' + k); return live(e, v => edit(m.id, k, v)); };
      return h('div.mat', f('자재', 'name', { list: 'log-mats', autocomplete: 'off' }), f('수량', 'qty', { placeholder: '예: 30장' }), f('받은 곳', 'from', { autocomplete: 'off' }), field('수량·규격 확인', { type: 'checkbox', value: m.ok, onchange: v => edit(m.id, 'ok', v) }), btn('', () => { L.auto.flush(); put(x => { x.mats = x.mats.filter(y => y.id !== m.id); }); draw(); }, { icon: 'x', kind: 'ghost', title: '이 자재 빼기' })); })); };
    draw(); return h('section', h('h2', '들어온 자재'), datalist('log-mats', L.matNames()), rows, h('div.row', btn('자재 추가', () => { L.auto.flush(); put(x => { (x.mats ||= []).push({ id: uid('m'), name: '', qty: '', from: '', ok: false }); }); draw(); }, { icon: 'plus' }), h('span.mute', '거래명세서도 사진으로 남겨')));
  }
  drawSide(); drawPage(); return el;
}
