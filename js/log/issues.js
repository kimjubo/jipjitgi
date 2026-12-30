// 문제·하자 추적
import { h, btn, badge, field, modal, segmented, toast, confirmBox, fmt } from '../core/ui.js';
import { uid } from '../core/model.js';
import { saveFile, csv } from '../core/files.js';
import { STAGES, stageOf } from '../data/stages.js';
import { SEV, STATUS, SOURCES, CHECKED_AT } from './data.js';
import { fill, photoStrip, datalist, refs, removePhotos, thumb, openPhoto } from './parts.js';
const sev = v => SEV.find(s => s[0] === v) || SEV[1], stat = v => STATUS.find(s => s[0] === v) || STATUS[0], order = { high: 0, mid: 1, low: 2 };
export const late = (i, today = fmt.iso(new Date())) => i.status !== 'done' && !!i.due && i.due < today;

export async function editIssue(L, init, done) {
  const now = fmt.iso(new Date()), isNew = !init.id, id = init.id || uid('is'), x = { title: '', sev: 'mid', status: 'open', where: '', owner: '', due: '', stage: '', note: '', fix: '', date: now, ...init };
  const names = Object.values(L.log.days).flatMap(d => (d.crew || []).map(c => c.name)).concat(L.log.issues.map(i => i.owner)).filter(Boolean);
  const F = { title: field('무슨 문제', { value: x.title, maxLength: 80, placeholder: '예: 욕실 창 밑이 젖음' }), sev: field('심각도', { value: x.sev, options: SEV.map(s => [s[0], s[1]]), hint: '위험·멈춤은 풀릴 때까지 그 자리 일을 멈춰' }), status: field('상태', { value: x.status, options: STATUS }), where: field('어디', { value: x.where, placeholder: '예: 1층 욕실 북쪽 벽' }), stage: field('공정', { value: x.stage, options: [['', '고르기'], ...STAGES.map(s => [s.id, s.name])] }),
    owner: field('고칠 사람', { value: x.owner, list: 'log-owners', autocomplete: 'off' }), due: field('언제까지', { type: 'date', value: x.due }), date: field('발견한 날', { type: 'date', value: x.date }), note: field('자세히', { type: 'textarea', value: x.note }), fix: field('어떻게 고쳤나', { type: 'textarea', value: x.fix, placeholder: '고친 날, 방법, 다시 확인한 결과' }) };
  F.title.classList.add('full'); F.note.classList.add('full'); F.fix.classList.add('full');
  const v = await modal({ title: isNew ? '문제 적기' : '문제 고치기', wide: true, body: h('div.v-log.issuedlg', datalist('log-owners', names), h('div.form', Object.values(F)), h('h4', '사진'), photoStrip(L, m => m.issue === id, { date: x.date, issue: id }, { small: true })), actions: [...(isNew ? [] : [{ label: '지우기', value: 'del', kind: 'danger' }]), { label: '취소', value: null }, { label: '저장', value: 'ok', kind: 'primary' }] });
  if (v === 'del') { if (!await confirmBox('문제 지우기', '기록이 사라져. 고쳤으면 지우지 말고 "끝"으로 바꿔. 붙인 사진은 일지에 남아.', '지우기')) return; L.set(o => { o.issues = o.issues.filter(i => i.id !== id); }); return done?.(); }
  const out = Object.fromEntries(Object.entries(F).map(([k, f]) => [k, f.value().trim()]));
  if (v !== 'ok') { if (isNew) { const ph = Object.entries(L.log.photos).filter(([, m]) => m.issue === id).map(p => p[0]); if (ph.length) await removePhotos(L, ph); } return done?.(); }
  if (!out.title) { toast('무슨 문제인지 한 줄은 적어', 'bad'); return editIssue(L, { ...init, ...out, ...(isNew ? {} : { id }) }, done); }
  L.set(o => { const i = o.issues.findIndex(y => y.id === id), closed = out.status === 'done' ? (x.closed || now) : null, rec = { ...x, ...out, id, date: out.date || now, closed }; if (i >= 0) o.issues[i] = rec; else o.issues.push(rec); }); toast('적었어'); done?.();
}

export function issues(L) {
  const el = h('div.issues');
  const draw = () => {
    const list = [...L.log.issues].sort((a, b) => (a.status === 'done') - (b.status === 'done') || late(b) - late(a) || order[a.sev] - order[b.sev] || (a.due || '9') .localeCompare(b.due || '9')), open = list.filter(i => i.status !== 'done'), stop = open.filter(i => i.sev === 'high'), over = open.filter(i => late(i)), shown = L.ui.issues === 'open' ? open : list;
    fill(el, h('div.lead', h('h2', open.length ? `안 끝난 문제 ${open.length}건` : '안 끝난 문제 없음'), h('p.mute', [stop.length && `멈춰야 할 문제 ${stop.length}건`, over.length && `기한 지남 ${over.length}건`].filter(Boolean).join(', ') || '작은 것도 적어. 잔금 치르기 전에 이 목록부터 비워.')),
      h('div.bar', segmented([['open', '안 끝난 것'], ['all', `전체 ${list.length}`]], L.ui.issues, v => { L.ui.issues = v; draw(); }), btn('문제 적기', () => editIssue(L, {}, draw), { icon: 'plus', kind: 'primary' }), list.length > 0 && btn('표로 저장', save, { icon: 'down' })),
      h('ul.iss', shown.map(i => { const ph = Object.entries(L.log.photos).filter(([, m]) => m.issue === i.id).map(p => p[0]);
        return h('li' + (i.status === 'done' ? '.done' : ''), h('div.pics', ph.slice(0, 1).map(p => thumb(L, p, () => openPhoto(L, p, ph, draw))), ph.length > 1 && h('small', `${ph.length}장`)), h('div.what', h('button.ttl', { type: 'button', onclick: () => editIssue(L, i, draw) }, i.title), h('p.mute', [i.where, i.stage && stageOf(i.stage).name, `발견 ${fmt.date(fmt.parse(i.date))}`].filter(Boolean).join(' · ')), i.note && i.note !== i.title && h('p', i.note)),
          h('div.meta', badge(sev(i.sev)[2], sev(i.sev)[1]), h('span', i.owner || '담당 없음'), i.due && h('span' + (late(i) ? '.late' : ''), i.status === 'done' ? `${fmt.date(fmt.parse(i.closed || i.due))} 끝` : `${fmt.date(fmt.parse(i.due))}까지${late(i) ? ', 지남' : ''}`)),
          h('select', { 'aria-label': i.title + ' 상태', onchange: e => { const s = e.target.value; L.set(o => { const y = o.issues.find(y => y.id === i.id); y.status = s; y.closed = s === 'done' ? fmt.iso(new Date()) : null; }); draw(); } }, STATUS.map(([v, l]) => h('option', { value: v, selected: v === i.status }, l)))); })),
      h('div.tail', h('h3', '맡긴 일의 하자 기간'), h('p', '방수·지붕 3년, 미장·타일·실내건축 1년, 집의 구조 부분 5년이 기본이야. 계약서에 다르게 적었으면 계약서부터 봐. 문제를 찾은 날 사진과 함께 문자로 알려 둬.'), refs(SOURCES.issue, CHECKED_AT)));
  };
  const save = () => saveFile(`${L.store.project.meta.name}-문제목록.csv`, csv([['문제', '심각도', '상태', '위치', '공정', '담당', '발견일', '기한', '끝난 날', '내용', '조치', '사진 수'], ...L.log.issues.map(i => [i.title, sev(i.sev)[1], stat(i.status)[1], i.where, i.stage && stageOf(i.stage).name, i.owner, i.date, i.due, i.closed || '', i.note, i.fix, Object.values(L.log.photos).filter(m => m.issue === i.id).length])]), 'text/csv');
  draw(); return el;
}
