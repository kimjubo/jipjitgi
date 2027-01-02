// 점검 탭 맨 위 성적표. 한 줄씩 짧게 보여주고, 펼치면 근거, 더 보려면 그 화면으로.
import { h, btn, badge, fmt, icon } from '../core/ui.js';
import { SYSTEMS } from '../core/model.js';
import { buildReport } from './report.js';
import { summary } from './drafts.js';
const pct = v => Math.round(v * 100) + '%', law = r => typeof r.law === 'string' ? r.law : r.law?.text || '';
const fold = (id, name, end, cls, ...kids) => h('details.more.fold', { id: 'pl-rp-' + id }, h('summary', name, h('b.end' + (cls ? '.' + cls : ''), end), icon('chev', 16)), h('div.more-b', ...kids));
const table = rows => h('dl.rp', rows.map(([k, v, s]) => h('div', h('dt', k, s && h('small', s)), h('dd', v))));
const verdict = t => t.bad.length ? [`걸림 ${t.bad.length}`, 'bad'] : t.warn.length ? [`주의 ${t.warn.length}`, 'warn'] : [`통과 ${t.ok.length}${t.info.length ? `, 확인 ${t.info.length}` : ''}`, 'good'];
const issues = t => h('ul.rv', [...t.bad, ...t.warn].map(r => h('li', h('div.rvh', badge(r.status), h('b', r.title)), h('p', [r.value, r.limit && `기준 ${r.limit}`].filter(Boolean).join(', ')), law(r) && h('small', '근거: ' + law(r)))));
/** score, wheel: 이미 계산한 참고 점수와 휠체어 점검. boxes: 그 둘의 펼침 상자 */
export function reportBox({ store, go, focus }, { score, boxes: [scoreEl, wheelEl] }) {
  const p = store.project, d = store.derived, R = buildReport(p, d), a = d.areas, to = (id, t) => go ? btn(t, () => go(id), { icon: 'right' }) : '', flow = score.parts.find(v => v.id === 'flow'), c = R.cost?.total, big = [...R.rooms].sort((x, y) => x.fi - y.fi || y.area - x.area);
  return h('section.rpt', { 'aria-label': '성적표' },
    fold('sum', '집 개요', fmt.area(a.gross), '', table([['규모', summary(d, p.house)], ['뼈대', SYSTEMS[p.house.system]?.label || p.house.system], ['건폐율', fmt.n(a.bcr, 1) + '%'], ['용적률', fmt.n(a.far, 1) + '%'], ['신고·허가', R.permit?.type || '확인 필요']])),
    scoreEl,
    fold('use', '쓰임새', `실사용 ${pct(R.use)}`, '', table([['실사용률', pct(R.use), '벽 두께를 뺀 방 넓이 ÷ 연면적'], ['복도 비율', pct(R.hall), '벽 두께를 뺀 복도 ÷ 연면적'], ['채광·환기 창', R.light.n ? `${R.light.ok}/${R.light.n}칸 통과` : '잴 방이 없어', '건축물방화구조규칙 제17조'], ['남쪽 창', pct(R.south), '바깥 창 넓이 가운데 남쪽'], ['동선', `${flow.score}/${flow.max}`, '이 앱의 참고 기준']])),
    fold('rooms', '방별 면적', `${R.rooms.length}칸`, '', h('table.rpr', h('thead', h('tr', ['방', '안쪽 크기', '넓이'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', big.map(r => h('tr', h('th', { scope: 'row' }, h('button', { type: 'button', onclick: () => focus(r.fi, r.id) }, r.name, d.floors.length > 1 && h('small', ' ' + r.floor))), h('td', `${fmt.n(r.w / 1000, 1)}×${fmt.n(r.h / 1000, 1)}m`), h('td', fmt.m2(r.area)))))), h('p.sub', '벽 안쪽에서 잰 크기야. 방 목록에 적힌 넓이는 벽 중심선으로 재서 조금 더 커.')),
    fold('law', '법규', ...(R.law.list.length ? verdict(R.law) : ['계산 못 함', 'warn']), issues(R.law), R.law.info.length ? h('p.sub', `직접 확인할 것 ${R.law.info.length}개: ${R.law.info.slice(0, 4).map(r => r.title).join(', ')}${R.law.info.length > 4 ? ' 들' : ''}`) : '', to('site', '땅에서 자세히')),
    wheelEl,
    fold('fire', '소방', R.fire[0] ? R.fire[0].value.split(',')[0] : '확인', '', table([...R.fire.map(r => [r.title, r.value, law(r)]), ['1층에서 밖으로 나가는 문', `${R.exits}개`, '참고 기준. 창은 빼고 셌어']])),
    fold('heat', '단열·결로', ...(R.energy.list.length ? verdict(R.energy) : ['계산 못 함', 'warn']), issues(R.energy), to('engineering', '튼튼함·단열에서 자세히')),
    fold('cost', '공사비', c ? '약 ' + fmt.man(Math.round(c / 1e6) * 1e6) : '계산 못 함', R.budget && c > R.budget ? 'bad' : '', c ? table([['평당', fmt.man(Math.round(c / (a.gross / 3.305785) / 1e4) * 1e4)], ['내 예산', R.budget ? fmt.man(R.budget) : '아직 안 적음'], ...(R.budget ? [[c > R.budget ? '모자라는 돈' : '남는 돈', fmt.man(Math.round(Math.abs(c - R.budget) / 1e6) * 1e6)]] : [])]) : '', h('p.sub', '땅값은 빼고 예비비까지 넣은 추정값이야.'), to('budget', '예산에서 자세히')),
    h('p.sub', '점수와 판정은 참고용이고 법적 효력은 없어.'));
}
