// 누가 필요해: 전문가 목록과 섭외 상태
import { h, btn, icon, fmt, modal, group, row, segmented } from '../core/ui.js';
import { copy } from '../core/files.js';
import { checkStructure } from '../engine/structure.js';
import { STAGES } from '../data/stages.js';
import { fold, hero } from './parts.js';
import { EXPERTS, expertFor, builderNote, GROUPS, SOURCES, AS_OF } from '../data/team.js';

const STATUS = [['', '아직'], ['call', '연락함'], ['quote', '견적 받음'], ['done', '정함']];
const ORDER = new Map(STAGES.map((s, i) => [s.id, i]));
/** 사람마다 이 집에 필요한지와 비용 계산 */
export function evaluate(s) {
  const items = s.cost.groups.flatMap(g => g.items), eng = s.project.ext.engineering || {}; let big = '';
  try { big = checkStructure(s.project, s.d).filter(r => r.status === 'fail' || r.status === 'warn' && /구조계산/.test(r.limit)).map(r => r.title).slice(0, 4).join(', '); } catch (e) { console.warn('구조 검토 없음', e); }
  const x = { project: s.project, d: s.d, path: s.path, self: s.mode === '직영', works: s.cost.direct, fill: +eng.soil === 30, big, c: id => items.find(i => i.id === id)?.amount || 0, t: id => s.base[id]?.total || 0 };
  return EXPERTS.map(e => expertFor(e, x));
}
const range = c => { const r = v => Math.max(1, v >= 1e7 ? Math.round(v / 1e6) * 100 : Math.round(v / 1e5) * 10) * 1e4; return c ? `${fmt.man(r(c[0]))}~${fmt.man(r(c[1]))}` : '물어봐'; };

export function showSources() {
  return modal({ title: '근거와 확인 여부', wide: true, body: h('div', h('p', `확인일 ${fmt.date(AS_OF)}. "법 찾아보기" 화면에 실린 조문은 현행 전문과 대조했고, 나머지는 검색으로 본 내용이야. 신고하기 전에 담당 기관에 한 번 더 물어봐.`),
    h('ul.t-src', Object.values(SOURCES).map(v => h('li', h('span.badge.' + (v.ok ? 'ok' : 'warn'), v.ok ? '확인함' : '확인 필요'), h('div', h('p', v.text), h('small', v.law, v.url && [' · ', h('a', { href: v.url, target: '_blank', rel: 'noopener' }, '출처')])))))) });
}

/** 한 사람 자세히. 줄을 누르면 뜨는 창 */
async function person(s, e) {
  const now = () => s.store.ext('team', { people: {} }).people?.[e.id] || '', seg = h('div'), dot = (t, xs) => xs?.length > 0 && h('section', h('h4', t), h('ul', xs.map(q => h('li', q))));
  const draw = () => seg.replaceChildren(segmented(STATUS, now(), v => { s.save(t => { t.people[e.id] = v; }); draw(); seg.querySelector('[aria-pressed=true]')?.focus(); }, '어디까지 했어')); draw();
  const a = await modal({ title: e.name, body: h('div.t-sheet1', h('p.t-why', e.why), seg, h('dl.t-facts1', [['하는 일', e.does], ['언제', e.when], ['비용', e.cost ? `${range(e.cost)}. ${e.cost[2]}. 부가세 별도.` : `${e.costNote || '조건마다 달라. 2곳에 물어봐'}.`]].map(([k, v]) => h('div', h('dt', k), h('dd', v)))),
    dot('물어볼 것', e.ask), h('div', btn('질문 복사', () => copy(`${e.name}에게 물어볼 것\n` + e.ask.map(q => '- ' + q).join('\n')), { icon: 'copy' })),
    dot('이러면 피해', e.bad), h('section', h('h4', '진짜인지 확인'), h('p', e.check), e.look.length > 0 && h('div.row', e.look.map(([l, u]) => h('a.btn', { href: u, target: '_blank', rel: 'noopener' }, l))))),
    actions: [e.trade && { label: '견적 비교', value: 'quote', kind: e.pack ? '' : 'primary' }, e.pack && { label: '검토 요청서 만들기', value: 'pack', kind: 'primary' }].filter(Boolean) });
  if (!s.alive()) return; if (a === 'quote') { s.ui.trade = e.trade; s.tab('quotes'); } else if (a === 'pack') s.tab('pack'); else document.getElementById('ex-' + e.id)?.focus({ preventScroll: true });
}

export function peopleTab(s) {
  const all = evaluate(s), st = s.team.people, soon = (a, b) => ORDER.get(a.stage) - ORDER.get(b.stage), need = all.filter(e => e.level === 'must').sort(soon), done = need.filter(e => st[e.id] === 'done').length, left = need.filter(e => st[e.id] !== 'done');
  const next = left.find(e => !st[e.id]) || left[0], talked = next && st[next.id], phone = next && s.team.contacts.find(c => c.role === next.name && c.phone), set = (e, v) => s.save(t => { t.people[e.id] = v; });
  const line = e => { const r = row({ title: e.name, sub: [e.level === 'cond' ? '조건부' : e.level === 'opt' ? '있으면 좋아' : '', e.when, e.cost && range(e.cost)].filter(Boolean).join(' · '), value: st[e.id] ? STATUS.find(o => o[0] === st[e.id])?.[1] : '', onclick: () => person(s, e) }); r.id = 'ex-' + e.id; if (st[e.id] === 'done') r.classList.add('t-ok'); return r; };
  const live = all.filter(e => e.level !== 'none').sort(soon), none = all.filter(e => e.level === 'none').sort(soon), cur = next?.group || GROUPS[0][0], note1 = builderNote(s.project, s.path);
  const f = s.ui.groups ||= {};
  const box = ([g, name]) => { const xs = live.filter(e => e.group === g); if (!xs.length) return null; const n = xs.filter(e => st[e.id] === 'done').length;
    return h('details.t-ph', { open: f[g] ?? g === cur, ontoggle: e => { if (e.target.open !== (f[g] ?? g === cur)) f[g] = e.target.open; } }, h('summary', h('b', name), h('span', n ? `${xs.length}명 중 ${n}명 정함` : `${xs.length}명`), icon('chev', 16)), xs.map(line)); };
  return [
    next ? hero({ k: talked ? '지금 정할 사람' : '지금 전화할 사람', title: next.name, text: next.why, facts: [['언제', next.when], ['비용(추정)', range(next.cost)]],
      actions: [phone && !talked ? h('a.btn.primary', { href: 'tel:' + String(phone.phone).replace(/[^\d+*#]/g, '') }, `${phone.name}에게 전화`) : btn('물어볼 것 보기', () => person(s, next), { kind: 'primary' }), btn(talked ? '정했어' : '연락했어', () => set(next, talked ? 'done' : 'call')), phone && !talked && btn('물어볼 것', () => person(s, next), { kind: 'ghost' })] })
      : hero({ title: '꼭 필요한 사람을 다 정했어', text: '이제 견적을 견주고 계약해.', actions: [btn('견적 보기', () => s.tab('quotes'), { kind: 'primary' })] }),
    h('section', h('h2', '만날 사람'), h('p.t-cap', `꼭 필요한 ${need.length}명 중 ${done}명 정했어.`), GROUPS.map(box), none.length > 0 && fold(s, 'none', `지금은 필요 없는 사람 ${none.length}명`, h('div.t-flat', none.map(line)))),
    group('준비해 둘 것', [row({ title: '건축사에게 보내기', sub: '도면과 질문을 한 묶음으로', icon: 'sheet', onclick: () => s.tab('pack') }), row({ title: '연락처', sub: '업체, 관공서, 급할 때 번호', icon: 'people', value: s.team.contacts.length || '', onclick: () => s.tab('contacts') }), row({ title: '내 책임', sub: '보험, 일당 세금, 매달 신고', icon: 'check', onclick: () => s.tab('duty') })],
      h('span', '새 집 설계는 신고든 허가든 건축사가 해야 해. 전기, 가스, 정화조도 등록업체만 할 수 있어.', note1 && ' ' + note1))
  ].filter(Boolean);
}
