// 누가 필요해: 전문가 목록과 섭외 상태
import { h, btn, badge, icon, fmt, modal } from '../core/ui.js';
import { copy } from '../core/files.js';
import { checkStructure } from '../engine/structure.js';
import { STAGES } from '../data/stages.js';
import { EXPERTS, expertFor, builderNote, GROUPS, LEVEL, SOURCES, AS_OF } from '../data/team.js';

const STATUS = [['', '아직'], ['call', '연락함'], ['quote', '견적 받음'], ['done', '정함']];
const RANK = { must: 0, cond: 1, opt: 2, none: 3 }, ORDER = new Map(STAGES.map((s, i) => [s.id, i]));
/** 사람마다 이 집에 필요한지와 비용 계산 */
export function evaluate(s) {
  const items = s.cost.groups.flatMap(g => g.items), eng = s.project.ext.engineering || {}; let big = '';
  try { big = checkStructure(s.project, s.d).filter(r => r.status === 'fail' || r.status === 'warn' && /구조계산/.test(r.limit)).map(r => r.title).slice(0, 4).join(', '); } catch (e) { console.warn('구조 검토 없음', e); }
  const x = { project: s.project, d: s.d, path: s.path, self: s.mode === '직영', works: s.cost.direct, fill: +eng.soil === 30, big, c: id => items.find(i => i.id === id)?.amount || 0, t: id => s.base[id]?.total || 0 };
  return EXPERTS.map(e => expertFor(e, x));
}
const range = c => { const r = v => Math.max(1, v >= 1e7 ? Math.round(v / 1e6) * 100 : Math.round(v / 1e5) * 10) * 1e4; return c ? `${fmt.man(r(c[0]))}~${fmt.man(r(c[1]))}` : '물어봐'; };

export function showSources() {
  return modal({ title: '근거와 확인 여부', wide: true, body: h('div', h('p', `확인일 ${fmt.date(AS_OF)}. "법령 원문" 화면에 실린 조문은 현행 전문과 대조했고, 나머지는 검색으로 본 내용이야. 신고하기 전에 담당 기관에 한 번 더 물어봐.`),
    h('ul.t-src', Object.values(SOURCES).map(v => h('li', h('span.badge.' + (v.ok ? 'ok' : 'warn'), v.ok ? '확인함' : '확인 필요'), h('div', h('p', v.text), h('small', v.law, v.url && [' · ', h('a', { href: v.url, target: '_blank', rel: 'noopener' }, '출처')])))))) });
}

export function peopleTab(s) {
  const all = evaluate(s), st = s.team.people, need = all.filter(e => e.level === 'must'), done = need.filter(e => st[e.id] === 'done').length;
  const next = need.filter(e => st[e.id] !== 'done').sort((a, b) => ORDER.get(a.stage) - ORDER.get(b.stage)).slice(0, 3);
  const jump = id => { s.ui.open = id; s.redraw(); setTimeout(() => document.getElementById('ex-' + id)?.scrollIntoView({ block: 'center' }), 60); };
  const row = e => h('details.t-ex', { id: 'ex-' + e.id, open: s.ui.open === e.id, ontoggle: ev => { if (ev.target.open) s.ui.open = e.id; else if (s.ui.open === e.id) s.ui.open = null; } },
    h('summary', h('span.t-name', e.name), badge(LEVEL[e.level][0], LEVEL[e.level][1]), h('span.t-when', e.when), h('span.t-cost', range(e.cost)), st[e.id] ? h('span.t-st', STATUS.find(o => o[0] === st[e.id])?.[1]) : h('span.t-st')),
    h('div.t-det', h('div', h('p', e.why), h('p', h('b', '하는 일 '), e.does), h('h4', '진짜인지 확인'), h('p', e.check), e.look.length > 0 && h('p.row', e.look.map(([l, u]) => h('a', { href: u, target: '_blank', rel: 'noopener' }, l))), h('p.t-cap', e.cost ? `비용 ${range(e.cost)}. ${e.cost[2]}. 부가세 별도.` : `비용은 ${e.costNote || '조건마다 달라. 2곳에 물어봐'}.`)),
      h('div', h('h4', '물어볼 것'), h('ul', e.ask.map(q => h('li', q))), h('h4.t-bad', '이러면 피해'), h('ul', e.bad.map(q => h('li', q)))),
      h('div.t-act', h('div.field', h('label', { htmlFor: 'st-' + e.id }, '어디까지 했어'), h('select', { id: 'st-' + e.id, onchange: ev => { const v = ev.target.value; s.save(t => { t.people[e.id] = v; }); } }, STATUS.map(([v, l]) => h('option', { value: v, selected: (st[e.id] || '') === v }, l)))),
        btn('질문 복사', () => copy(`${e.name}에게 물어볼 것\n` + e.ask.map(q => '- ' + q).join('\n')), { icon: 'copy' }),
        e.trade && btn('견적 비교', () => { s.ui.trade = e.trade; s.tab('quotes'); }, { icon: 'won' }), e.pack && btn('검토 요청서 만들기', () => s.tab('pack'), { kind: 'primary' }))));
  return [
    h('section.t-next', h('div', h('p.t-big', next.length ? '지금 전화할 사람' : '꼭 필요한 사람을 다 정했어'), h('p.t-cap', `꼭 필요한 ${need.length}명 중 ${done}명 정함`)),
      h('div.row', next.map(e => btn(e.name, () => jump(e.id), { icon: 'right' })))),
    ...(builderNote(s.project, s.path) ? [h('p.t-lead', h('b', '시공사. '), builderNote(s.project, s.path))] : []),
    h('p.t-lead', '새 집 설계는 신고든 허가든 건축사가 해야 해. 이 앱은 네가 미리 준비해서 시간과 돈을 줄이는 도구야. 전기, 가스, 정화조도 등록업체만 할 수 있어.'),
    ...GROUPS.map(([g, name]) => h('section', h('h2', name), all.filter(e => e.group === g).sort((a, b) => (a.level === 'none') - (b.level === 'none') || ORDER.get(a.stage) - ORDER.get(b.stage)).map(row))),
    h('p', btn('근거 보기', showSources, { icon: 'info' }))
  ];
}
