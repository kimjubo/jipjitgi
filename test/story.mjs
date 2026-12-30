// node test/story.mjs : 이야기책 엮기·쪽 나누기. 기대값은 손으로 센 것
import assert from 'assert';
import { defaultProject, derive } from '../js/core/model.js';
import { gather, bind, paginate, storyInit, spanDays, wrap, photoRows, PAGE, WIDTH } from '../js/log/story.js';
import { fresh } from '../js/log/data.js';
const p = defaultProject(), d = derive(p), near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} != ${b}`);
assert.equal(spanDays('2026-03-02', '2026-03-02'), 1); assert.equal(spanDays('2026-02-27', '2026-03-02'), 4); assert.equal(spanDays('2026-12-31', '2027-01-01'), 2); assert.equal(spanDays('', ''), 0);
// 줄 바꿈: 폭 10, 글자 1 → 한글 10자. 띄어쓰기에서 끊고, 긴 낱말만 자른다
assert.deepEqual(wrap('가나다라마 바사아자 차', 10, 1), ['가나다라마 바사아자', '차']); assert.deepEqual(wrap('가나다라마바사아자차카타', 10, 1), ['가나다라마바사아자차', '카타']); assert.deepEqual(wrap('가\n\n나\n', 10, 1), ['가', '', '나']);
// 사진 두 장: 4:3 둘 → 높이 (166-5)/(4/3*2)=60.375, 폭 80.5. 한 장 세로 3:4 → 높이 104에서 멈춤, 폭 78
assert.equal(WIDTH, 166); let r = photoRows([{ w: 4, h: 3 }, { w: 4, h: 3 }, { w: 3, h: 4 }]); near(r[0].h, 60.375); near(r[0].cells[1].x, 85.5); near(r[1].h, 104); near(r[1].cells[0].w, 78);

const log = { ...fresh(), days: {
  '2026-02-20': { work: '경계측량', tasks: [{ id: 'p_survey', name: '경계측량', stage: 'prep' }] },
  '2026-03-10': { work: '기초 부음', weather: '맑음', trouble: '레미콘이 늦음', tasks: [{ id: 'f_pour', name: '기초', stage: 'foundation' }], crew: [{ kind: 'firm', n: 4, unit: '1' }, { kind: 'daily', unit: '1', name: '홍길동', wage: 1 }] },
  '2026-03-12': { next: '내일 할 일만 적음' }, '2026-03-20': { work: '벽 세움', tasks: [{ id: 'fr_wall1', name: '벽', stage: 'frame' }] } },
photos: { a: { date: '2026-03-10', w: 4, h: 3, at: 2 }, b: { date: '2026-03-10', w: 4, h: 3, at: 1, cap: '먼저' }, c: { date: '2026-03-11', hid: 'rebar', w: 3, h: 4 }, gone: { date: '2026-03-11' }, i: { date: '2026-03-20', issue: 'x' } } };
const insp = { 'foundation/간격': { r: 'pass', at: new Date(2026, 2, 10, 9).toISOString(), memo: '200' }, 'site/깊이': { r: 'fail', at: new Date(2026, 2, 5, 9).toISOString() }, 'x/없는질문': { r: 'pass', at: new Date(2026, 2, 5).toISOString() }, 'frame/안봄': { r: '', at: '' } };
const questions = { 'foundation/간격': { q: '철근 간격이 맞아?', stage: 'foundation' }, 'site/깊이': { q: '깊이가 맞아?', stage: 'site' }, 'frame/안봄': { q: '-', stage: 'frame' } };
const g = gather({ log, insp, questions, system: '목구조', have: new Set(['a', 'b', 'c', 'i']) });
assert.equal(g.gone, 1); assert.deepEqual(g.entries.map(e => [e.date, e.stage]), [['2026-02-20', 'prep'], ['2026-03-05', 'site'], ['2026-03-10', 'foundation'], ['2026-03-11', 'foundation'], ['2026-03-12', 'foundation'], ['2026-03-20', 'frame']]);
assert.deepEqual(g.entries[2].photos.map(x => x.id), ['b', 'a']); assert.equal(g.entries[2].people, 5); assert.equal(g.entries[2].insp[0].memo, '200'); assert.equal(g.entries[3].photos[0].cap, '기초 철근 간격과 받침');
// 책: 내일 할 일만 있는 날은 빠진다. 공사 일수 = 3/5 ~ 3/20 = 16일(준비 단계는 뺌)
const b = bind(g.entries, storyInit(), d); assert.deepEqual(b.chapters.map(c => [c.stage, c.entries.length]), [['prep', 1], ['site', 1], ['foundation', 2], ['frame', 1]]); assert.deepEqual([b.stats.span, b.stats.days, b.stats.photos, b.stats.checks, b.stats.people], [16, 5, 4, 1, 5]); assert.deepEqual(b.gaps, ['인허가·착공신고']);
near(b.stats.gross, 98.28); // 12.6 × 7.8m
const cut = bind(g.entries, { ...storyInit(), trouble: false, insp: false, offDays: { '2026-02-20': 1 }, offPhotos: { b: 1 } }, d); assert.deepEqual(cut.chapters.map(c => c.stage), ['foundation', 'frame']); assert.equal(cut.stats.photos, 2); assert.equal(cut.chapters[0].entries[0].trouble, ''); // b와 문제 사진 i가 빠짐
// 쪽: 표지 + 머리말 + 숫자 + 장 넷. 모든 글·사진이 종이 안
const opt = { title: '우리 집', author: '나', intro: '시작', address: '' }; assert.deepEqual([...new Set(paginate(b, opt).map(x => x.title))], ['표지', '머리말', '숫자로 보는 우리 집', '준비·설계', '가설·토공', '기초', '골조']);
const text = JSON.stringify(paginate(b, opt)); assert(!text.includes('홍길동')); assert(!/undefined|NaN/.test(text)); // 사람 이름은 책에 안 나온다
const long = { ...log, days: { '2026-03-10': { work: Array(400).fill('콘크리트를 붓고 표면을 고르게 폈다').join(' '), tasks: [{ stage: 'foundation', name: 'x' }] } }, photos: Object.fromEntries(Array.from({ length: 31 }, (_, i) => ['p' + i, { date: '2026-03-10', w: i % 3 ? 4 : 3, h: i % 3 ? 3 : 4, at: i, cap: '설명 '.repeat(i) }])) };
const lp = paginate(bind(gather({ log: long }).entries, storyInit(), d), { ...opt, intro: '머리말 '.repeat(900) }); assert(lp.length > 12); assert.equal(lp.flatMap(x => x.items).filter(i => i.t === 'img').length, 32); // 표지 1 + 31
for (const x of lp) for (const i of x.items) { if (i.t === 'img') assert(i.x >= 0 && i.x + i.w <= PAGE.w - (x.kind === 'cover' ? 0 : PAGE.x) + .01 && i.y + i.h <= PAGE.bottom + .01); if (i.t === 'text') assert(i.y <= 285 && i.y > 0); }
assert.equal(paginate(bind([], storyInit(), d), { ...opt, intro: '' }).length, 2); // 기록이 없어도 표지와 숫자
const empty = structuredClone(p); empty.house.floors[0].rooms = []; empty.house.floors[0].openings = []; assert.equal(paginate(bind([], storyInit(), derive(empty)), { ...opt, intro: '' }).length, 2);
console.log('이야기책 통과', lp.length, '쪽');
