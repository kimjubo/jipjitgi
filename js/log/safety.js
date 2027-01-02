// 매일 작업 전 안전 점검(TBM)
import { h, btn, badge, field, note, toast, fmt, more } from '../core/ui.js';
import { STAGES } from '../data/stages.js';
import { TBM_COMMON, TBM_STAGE, SOURCES, CHECKED_AT, weatherStops } from './data.js';
import { dayLabel, shift, heads } from './calc.js';
import { fill, chip, refs } from './parts.js';
import { fold } from '../work/pages.js';
export const tbmItems = stages => { const seen = new Set(), out = TBM_COMMON.map(([k, t]) => ['c.' + k, t]); for (const s of stages) for (const [k, t] of TBM_STAGE[s] || []) if (!seen.has(t)) { seen.add(t); out.push([s + '.' + k, t]); } return out; };
export function safety(L) {
  const el = h('div.safety');
  const draw = () => {
    const date = L.ui.date, today = fmt.iso(new Date()), cur = () => L.log.tbm[date] || {}, t = cur(), day = L.log.days[date] || {}, D = fmt.parse(date), put = fn => L.set(o => { const x = o.tbm[date] ||= { stages: stages(), checks: {} }; x.stages ||= stages(); x.checks ||= {}; fn(x); });
    const guess = [...new Set([...(day.tasks || []).map(x => x.stage), ...(day.tasks?.length ? [] : L.tasks().filter(x => x.start <= D && x.end >= D && x.status !== 'done').map(x => x.stage))])].filter(s => TBM_STAGE[s]), stages = () => cur().stages || guess;
    const move = n => { L.auto.flush(); L.ui.date = shift(date, n); L.ui.month = L.ui.date.slice(0, 7); draw(); }, stops = h('div.stops'), drawStops = () => fill(stops, ...weatherStops(cur()).map(([k, m]) => note(k, m)));
    const wx = (label, key, suffix, step = 1) => L.auto.live(field(label, { type: 'number', value: t[key] ?? '', suffix, step }), v => { put(x => { x[key] = v; }); drawStops(); });
    const items = h('ul.rows.checks'), foot = h('div.finish');
    const drawItems = () => { const c = cur().checks || {}, list = tbmItems(stages()), left = list.filter(([k]) => !c[k]).length;
      fill(items, ...list.map(([k, text]) => { const id = 'tbm-' + k, set = v => { put(x => { if (v) x.checks[k] = v; else delete x.checks[k]; x.done = null; }); drawItems(); document.getElementById(id)?.focus({ preventScroll: true }); }; return h('li' + (c[k] ? '.on' : ''), h('input', { type: 'checkbox', id, checked: c[k] === 'ok', onchange: e => set(e.target.checked ? 'ok' : null) }), h('label', { htmlFor: id }, text), chip('해당 없음', c[k] === 'na', () => set(c[k] === 'na' ? null : 'na'))); }));
      fill(foot, cur().done ? h('p', badge('ok', '점검 끝'), ` ${cur().time || ''} ${cur().people || 0}명. 이제 시작해.`) : h('div.row', btn(left ? `남은 확인 ${left}개` : '점검 끝, 일 시작', () => { L.auto.flush(); const hot = weatherStops(cur()).some(s => s[0] === 'fail'); put(x => { x.done = Date.now(); x.time ||= new Date().toTimeString().slice(0, 5); x.people ||= String(crew || 1); }); toast(hot ? '점검 저장. 위에 멈출 일이 있어, 그건 하지 마' : '점검 끝', hot ? 'bad' : ''); draw(); }, { kind: 'primary', disabled: left > 0 }), left > 0 && h('span.mute', '하나라도 안 되면 고치고 시작해. 없는 일은 "해당 없음".'))); };
    const crew = (day.crew || []).reduce((s, c) => s + heads(c), 0), drawStages = () => fill(stageBox, ...STAGES.filter(s => TBM_STAGE[s.id]).map(s => chip(s.name, stages().includes(s.id), () => { put(x => { x.stages = x.stages.includes(s.id) ? x.stages.filter(y => y !== s.id) : [...x.stages, s.id]; x.done = null; }); drawStages(); drawItems(); el.querySelector('[data-key=tbmstage] summary').firstChild.textContent = say(); }))), stageBox = h('div.chips');
    const recent = Array.from({ length: 14 }, (_, i) => shift(today, i - 13)); drawStages(); drawItems(); drawStops();
    const say = () => { const on = STAGES.filter(s => stages().includes(s.id)).map(s => s.name); return on.length ? `오늘 하는 일: ${on.join(', ')}` : '오늘 하는 일 고르기'; };
    fill(el, h('div.monthbar', btn('', () => move(-1), { icon: 'left', kind: 'ghost', title: '하루 전' }), h('h2', dayLabel(date)), btn('', () => move(1), { icon: 'right', kind: 'ghost', title: '하루 뒤' }), date !== today && btn('오늘', () => { L.auto.flush(); L.ui.date = today; L.ui.month = today.slice(0, 7); draw(); })),
      fold(L.ui.open, 'tbmstage', say(), stageBox), items, foot,
      h('div.sos', h('h2', '사고가 나면 119'), h('p', '사람부터 옮기지 말고 119. 떨어진 사람은 목을 움직이지 마. 말할 주소:'), h('p.addr', L.store.project.meta.address || '주소가 아직 없어. 땅 화면에서 넣어.')),
      h('section', h('h2', '날씨 때문에 멈출 일'), stops, h('div.wxgrid', wx('체감온도', 'feel', '도'), wx('최저기온', 'min', '도'), wx('바람', 'wind', 'm/s'), wx('비(1시간)', 'rain', 'mm', .5), wx('눈(1시간)', 'snow', 'cm', .5))),
      h('section', h('h2', '회의 기록'), L.auto.live(field('오늘 제일 위험한 일과 막을 방법', { type: 'textarea', value: t.risk || '', placeholder: '예: 지붕 합판 올리기. 안전대 걸고, 밑에는 아무도 안 들어감.' }), v => put(x => { x.risk = v.trim(); })), h('div.wxgrid', L.auto.live(field('시작 시각', { type: 'time', value: t.time || '' }), v => put(x => { x.time = v; })), L.auto.live(field('참석', { type: 'number', min: 1, value: t.people || crew || '', suffix: '명' }), v => put(x => { x.people = v; })))),
      more('최근 14일', h('ul.recent', recent.map(iso => { const ok = L.log.tbm[iso]?.done, worked = L.log.days[iso]?.crew?.length; return h('li', h('button', { type: 'button', class: ok ? 'ok' : worked ? 'miss' : '', 'aria-current': iso === date ? 'date' : null, 'aria-label': `${dayLabel(iso)} ${ok ? '점검함' : worked ? '사람이 왔는데 점검 안 함' : '기록 없음'}`, onclick: () => { L.auto.flush(); L.ui.date = iso; L.ui.month = iso.slice(0, 7); draw(); } }, h('b', String(+iso.slice(8))), h('small', ok ? '점검' : worked ? (iso === today ? '아직' : '빠짐') : '-'))); }))),
      refs(SOURCES.safety, CHECKED_AT));
  };
  draw(); return el;
}
