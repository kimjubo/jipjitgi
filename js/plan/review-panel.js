// '이 평면 점검' 판
import { h, btn, badge, note, icon, fmt } from '../core/ui.js';
import { reviewPlan, ADVICE_AS_OF } from './advice.js';
import { PYEONG } from '../core/model.js';
const TXT = { fail: '꼭 고쳐', warn: '불편', tip: '제안' }, KIND = { fail: 'fail', warn: 'warn', tip: 'info' };
export function reviewPanel({ S, store, commit, focus, say }) {
  const p = store.project, d = store.derived, r = reviewPlan(p, d), geo = d.warnings, floors = d.floors, n = r.items.length + geo.length;
  const card = v => h('li', h('div.rvh', badge(KIND[v.level], TXT[v.level]), floors.length > 1 && h('span.sub', floors[v.floor]?.name)), h('b', v.title), h('p', v.msg), v.law && h('small', '근거: ' + v.law),
    h('div.row', v.ids?.length ? btn('어디야', () => focus(v.floor, v.ids[0]), { icon: 'search' }) : null, v.fix && btn(v.fix.label, () => { let ok; commit('점검: ' + v.fix.label, (_, q) => { ok = v.fix.run(q); }); say(ok ? v.fix.label + ' 완료. 마음에 안 들면 되돌려' : '자리가 없어서 못 했어. 직접 옮겨 봐', ok ? '' : 'bad'); }, { kind: 'primary' })));
  return h('div.pn', h('div.pnh', h('h2', '이 평면 점검')), h('p.big', `${r.passed.length}/${r.total}`, h('span', n ? `고칠 곳 ${n}개` : '다 통과')),
    geo.length ? h('ul.rv', geo.map(w => card({ level: 'fail', title: w.msg, msg: /겹침/.test(w.msg) ? '두 방이 같은 자리를 차지해. 하나를 끌어서 떼어 놔.' : /대지/.test(w.msg) ? '땅·법규 화면에서 집 위치를 옮겨.' : /벽 위/.test(w.msg) ? '벽으로 끌어다 놓거나 지워.' : '폭을 줄이거나 벽을 늘려.', floor: Math.max(0, floors.findIndex(f => f.id === w.floor)), ids: w.ids }))) : null,
    r.items.length ? h('ul.rv', r.items.map(card)) : !geo.length && note('info', '살기에 걸리는 곳을 못 찾았어. 3D 목업에서 눈높이로 한 번 걸어 봐.'),
    h('details', h('summary', `통과한 점검 ${r.passed.length}개`), h('ul.pass', r.passed.map(v => h('li', icon('check', 16), v)))),
    h('p.sub', `연면적 ${fmt.m2(d.areas.gross)}은 ${fmt.n(d.areas.gross / PYEONG, 1)}평. 채광·환기와 천장 높이는 법 기준(${fmt.date(ADVICE_AS_OF)} 국가법령정보센터 검색 요약으로 확인, 원문 대조는 아직)이고, 나머지는 설계할 때 흔히 쓰는 권장값이야. 최종 판단은 건축사에게 받아.`));
}
