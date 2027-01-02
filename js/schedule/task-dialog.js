// 작업 하나 보기·기록, 작업 추가 창
import { h, modal, field, badge, toast, confirmBox, fmt, more } from '../core/ui.js';
import { STAGES, stageOf } from '../data/stages.js';
import { fresh, parseDay } from '../engine/schedule.js';
const set = (store, fn) => store.setExt('schedule', o => { o.records ||= {}; o.custom ||= []; fn(o); }, fresh());
const cleaned = r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '' && v != null && v !== 0 && v !== false && !(Array.isArray(v) && !v.length)));
export const STATUS = { todo: ['info','예정'], doing: ['warn','진행 중'], done: ['ok','완료'], late: ['fail','밀림'] };
export const cal = { work: '일(현장)', office: '일(평일)', cure: '일(매일)' };

/** 아직 완료 안 된 앞 작업 전부 */
function before(tasks, id) { const by = new Map(tasks.map(t => [t.id, t])), seen = new Set(), st = [...by.get(id).deps]; while (st.length) { const i = st.pop(); if (seen.has(i)) continue; seen.add(i); st.push(...by.get(i).deps); } return [...seen].map(i => by.get(i)).filter(t => t.status !== 'done'); }

/** 완료 처리. 확인 항목이 남았거나 앞 작업이 비었으면 물어본다 → 성공 여부 */
export async function finishTask(store, tasks, id, { start, end, extra = {} } = {}) {
  const t = tasks.find(x => x.id === id), iso = fmt.iso(new Date()), checks = extra.checks || t.record.checks || [];
  if (t.hold && t.check.some((_, i) => !checks.includes(i)) && !await confirmBox('확인 안 한 항목이 있어', `${t.name}: ${t.check.filter((_, i) => !checks.includes(i)).join(' / ')}`, '그래도 완료')) return false;
  const e = end || iso, prev = before(tasks, id); let fill = false;
  if (prev.length) { fill = await modal({ title: `앞 작업 ${prev.length}개가 아직이야`, body: h('div', h('p', prev.slice(0, 6).map(p => p.name).join(', ') + (prev.length > 6 ? ' 외' : '')), h('p', '이미 끝난 일이면 같이 완료로 적어. 날짜는 계획한 날로 넣고, 나중에 고칠 수 있어.')), actions: [{ label: '이 작업만', value: 'one' }, { label: '앞 작업도 완료', value: 'all', kind: 'primary' }] }); if (!fill) return false; }
  const min = (a, b) => a < b ? a : b;
  set(store, o => { if (fill === 'all') for (const p of prev) { const pe = min(fmt.iso(p.planEnd), e); o.records[p.id] = { ...o.records[p.id], start: min(o.records[p.id]?.start || fmt.iso(p.planStart), pe), end: pe }; }
    o.records[id] = cleaned({ ...o.records[id], ...extra, start: min(start || t.record.start || fmt.iso(t.start), e), end: e }); });
  toast(`${t.name} 완료. 뒤 일정을 다시 계산했어`); return true;
}
export function startTask(store, t) { set(store, o => { o.records[t.id] = cleaned({ ...o.records[t.id], start: fmt.iso(new Date()), end: '' }); }); toast(`${t.name} 시작`); }

export async function openTask(ctx, tasks, orders, id) {
  const { store } = ctx, t = tasks.find(x => x.id === id); if (!t) return; const r = t.record, names = ids => ids.map(i => tasks.find(x => x.id === i)?.name).filter(Boolean), next = names(tasks.filter(x => x.deps.includes(id)).map(x => x.id)), mine = orders.filter(o => o.taskId === id);
  const fs = field('실제 시작일', { type: 'date', value: r.start || '' }), fe = field('실제 끝난 날', { type: 'date', value: r.end || '' }), fd = field('기간', { type: 'number', value: r.days || t.planDays, min: 1, max: 365, suffix: cal[t.cal] }), fl = field('늦어진 날', { type: 'number', value: r.delay || 0, min: 0, max: 365, suffix: '일' }), fw = field('늦어진 까닭', { value: r.why || '', placeholder: '비, 자재 늦음, 인부 부족', maxLength: 80 });
  const boxes = t.check.map((c, i) => field(c, { type: 'checkbox', value: (r.checks || []).includes(i) })), st = STATUS[t.status];
  const row = (k, v) => v && h('div.kv', h('dt', k), h('dd', v));
  const body = h('div.v-schedule.taskdlg', h('div.when', h('strong', +t.start === +t.end ? fmt.date(t.start) : `${fmt.date(t.start)} ~ ${fmt.date(t.end)}`), h('p.mute', `${stageOf(t.stage).name} · ${t.who || '담당 안 정함'} · ${st[1]}${t.slip > 0 ? ` · 처음보다 ${t.slip}일 밀림` : ''}`)), (t.critical || t.hold) && h('p', t.hold && badge('fail', '검측 받고 넘어가'), t.critical && ' 하루 늦으면 입주도 하루 늦어.'), t.tip && h('p', t.tip),
    boxes.length > 0 && h('div.checks', h('h4', '넘어가기 전에 확인'), boxes), h('div.form', fs, fe), more('기간 고치기·늦어진 까닭', h('div.form', fd, fl, h('div.full', fw))),
    more('자세히', h('dl', t.slip > 0 && row('처음 계획', `${fmt.date(t.planStart)} ~ ${fmt.date(t.planEnd)}`), row('여유', t.critical ? '없음' : t.float > 0 ? `${t.float}일까지 늦어도 입주일은 그대로` : t.float === 0 ? '없음' : ''), row('날씨', t.weatherNote || (t.weather && `${t.weather}에 약한 작업`)), row('앞 작업', names(t.deps).join(', ')), row('뒤 작업', next.join(', ')), row('기간 근거', t.basis || (t.custom ? '' : '기준값. 업체와 확인')), mine.length > 0 && row('자재 주문', mine.map(o => `${fmt.date(o.order)}까지 ${o.names.join(', ')}`).join(' / ')))));
  const v = await modal({ title: t.name, body, actions: [t.custom ? { label: '삭제', value: 'del', kind: 'danger' } : { label: '이 작업 빼기', value: 'skip', kind: 'ghost' }, { label: '저장', value: 'save', kind: t.status === 'done' ? 'primary' : '' }, ...(t.status === 'done' ? [] : [{ label: '끝냈어', value: 'done', kind: 'primary' }])] });
  if (!v) return;
  if (v === 'del') { if (await confirmBox('작업을 지울까', `${t.name}. 앞뒤 작업은 다시 이어져.`, '지우기')) set(store, o => { o.custom = o.custom.filter(c => c.id !== id); delete o.records[id]; }); return; }
  if (v === 'skip') { if (await confirmBox('이 작업을 뺄까', `${t.name}이(가) 필요 없는 집일 때만 빼.${t.hold ? ' 이건 확인을 받는 멈춤점이라 빼면 위험해.' : ''} 일정 첫 화면 아래 '뺀 작업'에서 되돌릴 수 있어.`, '빼기')) set(store, o => { o.records[id] = { ...o.records[id], skip: true }; }); return; }
  const start = fs.value(), end = fe.value(), checks = boxes.map((b, i) => b.value() ? i : -1).filter(i => i >= 0), days = Math.round(fd.value()), extra = { days: days >= 1 && days !== t.planDays ? Math.min(days, 365) : 0, delay: Math.min(365, Math.max(0, Math.round(fl.value()) || 0)), why: fw.value().trim(), checks };
  if ((start && parseDay(start) == null) || (end && parseDay(end) == null)) return toast('날짜를 다시 봐', 'bad'); if (start && end && start > end) return toast('끝난 날이 시작일보다 빨라', 'bad');
  if (end && end > fmt.iso(new Date())) return toast('끝난 날은 오늘까지만 적을 수 있어', 'bad');
  if (v === 'done' || (end && !r.end)) return finishTask(store, tasks, id, { start, end, extra });
  set(store, o => { o.records[id] = cleaned({ ...o.records[id], ...extra, start, end }); }); toast('저장했어. 뒤 일정도 다시 계산했어');
}

export async function addTask(ctx, tasks) {
  const opt = tasks.map(t => [t.id, `${stageOf(t.stage).name}: ${t.name}`]), n = field('작업 이름', { maxLength: 40, placeholder: '예: 태양광 설치' }), s = field('단계', { options: STAGES.map(s => [s.id, s.name]), value: 'finish' }), d = field('기간', { type: 'number', value: 2, min: 1, max: 365, suffix: '일(현장)' }), w = field('담당', { maxLength: 30, placeholder: '예: 태양광 업체' }), a = field('이 작업 다음에 시작', { options: [['', '정하지 않음'], ...opt], value: '' }), b = field('이 작업 전에 끝내기', { options: [['', '정하지 않음'], ...opt], value: '' }), r = field('비 오면 못 하는 일', { type: 'checkbox' });
  if (!await modal({ title: '작업 추가', body: h('div.v-schedule.taskdlg', h('div.form', h('div.full', n), s, d, h('div.full', w), h('div.full', a), h('div.full', b), h('div.full', r))), actions: [{ label: '취소', value: null }, { label: '추가', value: true, kind: 'primary' }] })) return;
  const name = n.value().trim(); if (!name) return toast('작업 이름을 적어', 'bad');
  const by = new Map(tasks.map(t => [t.id, t])), A = a.value(), B = b.value(), up = i => i === B || (by.get(i)?.deps || []).some(up); if (A && B && up(A)) return toast('앞뒤가 뒤바뀌었어. 순서를 다시 골라', 'bad');
  set(ctx.store, o => { o.custom.push({ id: 'c' + Date.now().toString(36), name, stage: s.value(), days: Math.min(365, Math.max(1, Math.round(d.value()) || 1)), who: w.value().trim(), after: A, before: B, rain: r.value() }); }); toast(name + ' 추가');
}
