// 집짓기 이야기책 계산부(DOM 없음): 기록 → 장 → A4 쪽. 그리기는 story-pages.js, 화면은 story-view.js
import { STAGES } from '../data/stages.js';
import { hasDay, heads } from './calc.js';
import { hiddenShots } from './data.js';

/** 저장칸 ext.story. offDays·offPhotos=뺀 것만 적는다(새 기록은 저절로 들어간다). cover ''=3D 그림, 아니면 사진 id */
export const storyInit = () => ({ title: '', author: '', intro: '', cover: '', trouble: true, insp: true, offDays: {}, offPhotos: {} });
export const defaultTitle = name => `${name || '우리 집'} 짓는 이야기`;
const localDay = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayNum = iso => { const [y, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
/** 두 날짜 사이 날수(양 끝 포함) */
export const spanDays = (a, b) => a && b ? dayNum(b) - dayNum(a) + 1 : 0;

/**
 * 기록을 날짜와 단계로 엮는다.
 * log=ext.log, insp=ext.build.insp, questions={검측 key: {q, stage}}, stageOn(날짜)→공정표가 말하는 단계|'' , have=이 기기에 있는 사진 id Set(없으면 전부 있다고 본다)
 * → {entries:[{key(날짜), date, stage, weather, work, trouble, tasks, photos:[{id, cap, w, h, hid}], insp:[{q, r, memo}], people}], gone:이 기기에 없는 사진 수}
 */
export function gather({ log, insp = {}, questions = {}, system = '목구조', stageOn = () => '', have = null }) {
  const days = new Map(), shots = Object.fromEntries(hiddenShots(system).map(s => [s.id, s])), at = date => days.get(date) || days.set(date, { date, photos: [] }).get(date); let gone = 0;
  for (const [date, d] of Object.entries(log.days || {})) if (hasDay(d)) at(date).day = d;
  for (const [id, m] of Object.entries(log.photos || {})) { if (!m.date) continue; if (have && !have.has(id)) { gone++; continue; } at(m.date).photos.push({ id, cap: m.cap || shots[m.hid]?.name || '', w: m.w || 4, h: m.h || 3, hid: m.hid || '', issue: !!m.issue, at: m.at || 0 }); }
  const checks = {}; for (const [key, r] of Object.entries(insp)) { const date = r.at && localDay(r.at), q = questions[key]; if (!r.r || !date || !q) continue; ((checks[date] ||= {})[q.stage] ||= []).push({ q: q.q, r: r.r, memo: r.memo || '' }); }
  let last = ''; const out = [];
  for (const date of [...new Set([...days.keys(), ...Object.keys(checks)])].sort()) {
    const { day: d, photos = [] } = days.get(date) || {}, cs = checks[date] || {};
    if (d || photos.length) { const stage = stageOfDay(d, photos, shots) || stageOn(date) || Object.keys(cs)[0] || last || STAGES[0].id; last = stage; photos.sort((a, b) => a.at - b.at);
      out.push({ key: date, date, stage, weather: d?.weather || '', work: (d?.work || '').trim(), trouble: (d?.trouble || '').trim(), tasks: (d?.tasks || []).map(t => t.name).filter(Boolean), photos, insp: cs[stage] || [], people: (d?.crew || []).reduce((s, c) => s + heads(c), 0) }); delete cs[stage]; }
    for (const [stage, list] of Object.entries(cs)) out.push({ key: date, date, stage, weather: '', work: '', trouble: '', tasks: [], photos: [], insp: list, people: 0 });
  }
  return { entries: out, gone };
}
/** 그날 한 공정이 제일 많은 단계. 없으면 덮기 전 사진의 단계 */
function stageOfDay(d, photos, shots) {
  const n = {}, add = s => { if (STAGES.some(x => x.id === s)) n[s] = (n[s] || 0) + 1; }; (d?.tasks || []).forEach(t => add(t.stage)); if (!Object.keys(n).length) (d?.stages || []).forEach(add); if (!Object.keys(n).length) photos.forEach(p => add(shots[p.hid]?.stage));
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
}

const PAPER = ['prep', 'permit', 'approval']; // 서류 단계는 공사 일수에 안 넣는다
/** 고른 것만 남겨 장으로. → {chapters:[{stage, name, from, to, entries}], stats, gaps:[기록 없이 건너뛴 단계 이름]} */
export function bind(entries, S, d) {
  const ch = new Map();
  for (const e of entries) { if (S.offDays[e.key]) continue;
    const x = { ...e, trouble: S.trouble ? e.trouble : '', insp: S.insp ? e.insp : [], photos: e.photos.filter(p => !S.offPhotos[p.id] && (S.trouble || !p.issue)) };
    if (!x.work && !x.trouble && !x.tasks.length && !x.insp.length && !x.photos.length) continue; (ch.get(e.stage) || ch.set(e.stage, []).get(e.stage)).push(x); }
  const chapters = STAGES.filter(s => ch.has(s.id)).map(s => { const es = ch.get(s.id); return { stage: s.id, name: s.name, from: es[0].date, to: es[es.length - 1].date, entries: es }; }), all = chapters.flatMap(c => c.entries), dates = [...new Set(all.map(e => e.date))].sort();
  const i = STAGES.findIndex(s => s.id === chapters[0]?.stage), j = STAGES.findIndex(s => s.id === chapters[chapters.length - 1]?.stage), work = [...new Set(chapters.filter(c => !PAPER.includes(c.stage)).flatMap(c => c.entries.map(e => e.date)))].sort();
  const stats = { from: dates[0] || '', to: dates[dates.length - 1] || '', span: spanDays(work[0], work[work.length - 1]), days: dates.length, photos: all.reduce((s, e) => s + e.photos.length, 0), checks: all.reduce((s, e) => s + e.insp.filter(q => q.r === 'pass').length, 0), people: all.reduce((s, e) => s + e.people, 0),
    gross: d.areas.gross, building: d.areas.building, height: d.areas.height, floors: d.floors.filter(f => f.rooms.length).length, rooms: d.floors.reduce((s, f) => s + f.rooms.filter(r => r.type !== 'void').length, 0) };
  return { chapters, stats, gaps: i < 0 ? [] : STAGES.slice(i, j).filter(s => !ch.has(s.id)).map(s => s.name) };
}

/* ---------- 쪽 나누기. 단위 mm, A4 세로 ---------- */
export const PAGE = { w: 210, h: 297, x: 22, top: 30, bottom: 272 }, WIDTH = PAGE.w - 2 * PAGE.x;
/** 글자 폭 어림(브라우저에서는 실제 글꼴로 잰 함수를 넣는다) */
export const roughWidth = (s, size) => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? 1 : c === ' ' ? .33 : .6), 0) * size;
/** 띄어쓰기에서 줄을 바꾸고, 한 낱말이 한 줄보다 길 때만 글자에서 자른다 */
export function wrap(text, width, size, measure = roughWidth, weight = 400) {
  const out = [], fit = s => measure(s, size, weight) <= width;
  for (const para of String(text).replace(/\r/g, '').replace(/\t/g, ' ').split('\n')) { let line = '';
    for (const word of para.split(/ +/)) { const next = line ? line + ' ' + word : word; if (fit(next)) { line = next; continue; } if (line) out.push(line); line = ''; for (const c of word) { if (line && !fit(line + c)) { out.push(line); line = ''; } line += c; } }
    out.push(line); }
  while (out.length && !out[out.length - 1]) out.pop(); return out;
}
const MAX_H = 104, GAP = 5;
/** 사진 줄: 두 장씩 높이를 맞춰 자르지 않고 놓는다. → [{h, cells:[{p, w, h, x}]}] */
export function photoRows(photos, width = WIDTH) {
  const rows = []; for (let i = 0; i < photos.length; i += 2) { const g = photos.slice(i, i + 2), r = g.map(p => Math.max(.3, Math.min(4, p.w / p.h || 4 / 3))), h = Math.min(MAX_H, (width - GAP * (g.length - 1)) / r.reduce((s, v) => s + v, 0)); let x = 0; rows.push({ h, cells: g.map((p, k) => { const c = { p, w: r[k] * h, h, x }; x += c.w + GAP; return c; }) }); }
  return rows;
}
const dot = iso => iso.replace(/-/g, '.'), WD = '일월화수목금토', dayKo = iso => { const [y, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일 ${WD[new Date(y, m - 1, d).getDay()]}요일`; };
const n0 = v => Math.round(v).toLocaleString('ko-KR'), n1 = v => (Math.round(v * 10) / 10).toLocaleString('ko-KR');

/** 책 → 쪽 [{no, title, kind, items}]. item: {t:'text', x, y, s(크기), b(굵게), c(색), a(정렬), v} | {t:'img', id, x, y, w, h, fill} | {t:'line'|'box', …} */
export function paginate(book, { title, author, intro, address = '', coverId = '3d' }, measure = roughWidth) {
  const pages = [], st = book.stats; let cur, y;
  const text = (v, x, yy, s, o = {}) => cur.items.push({ t: 'text', v, x, y: yy, s, ...o }), open = (t, kind) => { cur = { no: pages.length + 1, title: t, kind, items: [] }; pages.push(cur); y = PAGE.top; };
  const lines = (v, s, lh, o = {}) => { for (const l of wrap(v, WIDTH, s, measure, o.b ? 700 : 400)) { room(lh); if (l) text(l, PAGE.x, y + s, s, o); y += lh; } };
  const room = h => { if (y + h > PAGE.bottom) { const t = cur.title; open(t, 'flow'); text(t, PAGE.x, 20, 3.3, { c: 'mute' }); } };
  // 표지
  open('표지', 'cover'); cur.items.push({ t: 'img', id: coverId, x: 0, y: 0, w: PAGE.w, h: 172, fill: true }); y = 196;
  for (const l of wrap(title, WIDTH, 12, measure, 700).slice(0, 3)) { text(l, PAGE.x, y + 8, 12, { b: 1 }); y += 16; } y += 6;
  for (const l of [st.from && `${dot(st.from)} ~ ${dot(st.to)}`, address, author].filter(Boolean)) for (const v of wrap(l, WIDTH, 4.6, measure).slice(0, 2)) { text(v, PAGE.x, y, 4.6, { c: 'mute' }); y += 7.4; }
  // 머리말
  if (intro.trim()) { open('머리말', 'flow'); text('머리말', PAGE.x, y + 7, 8, { b: 1 }); y += 20; lines(intro, 4.6, 8); }
  // 숫자
  open('숫자로 보는 우리 집', 'numbers'); text('숫자로 보는 우리 집', PAGE.x, y + 7, 8, { b: 1 }); y += 26;
  const cells = [st.span && ['공사 일수', n0(st.span) + '일', '현장 첫 기록부터 마지막 기록까지'], ['연면적', n1(st.gross) + '㎡', `${n1(st.gross / 3.305785)}평, ${st.floors}층`], ['건축면적', n1(st.building) + '㎡', '위에서 본 집 넓이'], ['방', st.rooms + '칸', '욕실, 현관, 복도까지 모두'], ['높이', n1(st.height / 1000) + 'm', '땅에서 지붕 꼭대기까지'], st.days && ['기록한 날', n0(st.days) + '일', '이 책에 실은 날'], st.photos && ['사진', n0(st.photos) + '장', '이 책에 실은 사진'], st.people && ['현장에 온 사람', n0(st.people) + '명', '날마다 센 사람을 모두 더한 수'], st.checks && ['검측 합격', n0(st.checks) + '번', '덮기 전에 직접 확인']].filter(Boolean);
  cells.forEach(([k, v, s], i) => { const x = PAGE.x + (i % 2) * 88, yy = y + Math.floor(i / 2) * 38; text(k, x, yy, 4, { c: 'mute' }); text(v, x, yy + 12, 11, { b: 1, c: 'accent' }); text(s, x, yy + 19, 3.4, { c: 'mute' }); });
  // 장
  for (const c of book.chapters) {
    open(c.name, 'chapter'); text(c.name, PAGE.x, y + 9, 10, { b: 1 }); text(c.from === c.to ? dot(c.from) : `${dot(c.from)} ~ ${dot(c.to)}`, PAGE.x, y + 18, 4, { c: 'mute' }); cur.items.push({ t: 'line', x: PAGE.x, y: y + 24, w: WIDTH }); y += 34;
    for (const e of c.entries) { const rows = photoRows(e.photos), first = e.work || e.tasks.length || e.trouble || e.insp.length ? 14 : (rows[0]?.h || 0) + 8;
      room(12 + first); text(dayKo(e.date), PAGE.x, y + 5, 5, { b: 1 }); if (e.weather) text(e.weather, PAGE.w - PAGE.x, y + 5, 3.8, { c: 'mute', a: 'end' }); y += 10;
      if (e.work) lines(e.work, 4.4, 7.4); else if (e.tasks.length) lines(e.tasks.join(', '), 4.4, 7.4);
      if (e.trouble) { y += 2; lines('막힌 일: ' + e.trouble, 4.4, 7.4, { c: 'mute' }); }
      if (e.insp.length) { y += 2; for (const q of e.insp) lines(`${q.r === 'pass' ? '검측 합격' : '검측 불합격'}: ${q.q}${q.memo ? ` (${q.memo})` : ''}`, 3.9, 6.4, { c: q.r === 'pass' ? 'accent' : 'bad' }); }
      if (rows.length) y += 3;
      for (const r of rows) { const caps = r.cells.map(k => k.p.cap ? wrap(k.p.cap, Math.max(30, k.w), 3.3, measure).slice(0, 3) : []), h = r.h + Math.max(...caps.map(v => v.length)) * 5 + 5; room(h);
        r.cells.forEach((k, i) => { cur.items.push({ t: 'img', id: k.p.id, x: PAGE.x + k.x, y, w: k.w, h: k.h }); caps[i].forEach((l, n) => text(l, PAGE.x + k.x, y + k.h + 4.6 + n * 5, 3.3, { c: 'mute' })); }); y += h; }
      y += 9; }
  }
  pages.forEach(p => { if (p.kind !== 'cover') p.items.push({ t: 'text', v: String(p.no), x: PAGE.w - PAGE.x, y: 284, s: 3.6, a: 'end', c: 'mute' }); }); return pages;
}
