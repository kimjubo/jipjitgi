// 월별 인건비 집계와 일용 신고용 CSV
import { h, btn, note, segmented, fmt } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { SOURCES, CHECKED_AT } from './data.js';
import { laborMonth, laborRows, dueDates, shiftMonth, monthOf, dayLabel, lastDay } from './calc.js';
import { fill, refs } from './parts.js';
export function labor(L) {
  const el = h('div.labor');
  const draw = () => {
    const ym = L.ui.month, mode = L.log.payout, m = laborMonth(L.log.days, ym, mode), due = dueDates(ym), T = m.total, months = [...new Set(Object.keys(L.log.days).map(monthOf))].sort(), all = months.map(k => [k, laborMonth(L.log.days, k, mode)]), move = k => { L.ui.month = shiftMonth(ym, k); draw(); }, area = L.store.derived.areas.gross;
    const firmSum = m.firms.reduce((s, f) => s + f.amount, 0), days = Array.from({ length: lastDay(ym) }, (_, i) => i + 1), num = v => h('td.num', v);
    fill(el, h('div.monthbar', btn('', () => move(-1), { icon: 'left', kind: 'ghost', title: '지난달' }), h('h2', `${+ym.slice(0, 4)}년 ${+ym.slice(5)}월`), btn('', () => move(1), { icon: 'right', kind: 'ghost', title: '다음 달' }), segmented([['day', '매일 지급'], ['month', '모아서 지급']], mode, v => { L.set(o => { o.payout = v; }); draw(); }, '지급 방법')),
      h('dl.facts', h('div', h('dt', '일용 인건비'), h('dd', fmt.won(T.gross)), h('small', `${m.people.length}명, ${fmt.n(T.units, 1)}공수`)), h('div', h('dt', '떼어 둘 세금(추정)'), h('dd', fmt.won(T.income + T.local)), h('small', '소득세 + 지방소득세')), h('div', h('dt', '업체 소속 사람 몫'), h('dd', fmt.won(firmSum)), h('small', '업체가 신고해. 여기선 참고만'))),
      m.warn.map(w => note('warn', w)),
      m.people.length ? h('div', h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': '사람별 인건비' }, h('table.pay', h('thead', h('tr', ['이름', '직종', '일수', '공수', '총액', '소득세', '지방세', '줄 돈'].map((t, i) => h('th' + (i > 1 ? '.num' : ''), t)))), h('tbody', m.people.map(p => h('tr', h('td', p.name), h('td', p.trades), num(p.days), num(fmt.n(p.unitSum, 1)), num(fmt.n(p.gross)), num(fmt.n(p.income)), num(fmt.n(p.local)), num(h('b', fmt.n(p.net)))))), h('tfoot', h('tr', h('td', { colSpan: 2 }, '합계'), num(T.days), num(fmt.n(T.units, 1)), num(fmt.n(T.gross)), num(fmt.n(T.income)), num(fmt.n(T.local)), num(fmt.n(T.net)))))),
        h('details', h('summary', '날짜별 출근표'), h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': '날짜별 출근표' }, h('table.att', h('thead', h('tr', h('th', '이름'), days.map(d => h('th', String(d))))), h('tbody', m.people.map(p => h('tr', h('td', p.name), days.map(d => h('td' + (p.units[d] ? '.on' : ''), p.units[d] ? String(p.units[d]) : ''))))))))) : h('p.empty', '이 달에 적은 일용이 없어. 일지의 "온 사람"에 이름과 일당을 적으면 여기서 합쳐.'),
      h('div.row.save', btn('일용 신고용 표 저장(.csv)', () => saveFile(`${L.store.project.meta.name}-일용노무비-${ym}.csv`, csv(laborRows(m, ym)), 'text/csv'), { icon: 'down', kind: 'primary', disabled: !m.people.length })),
      h('p.mute', '표에 주민등록번호 칸은 비어 있어. 신고할 때만 직접 채우고, 다른 사람에게 보내지 마. 이 앱에는 적지 마.'),
      h('section.due', h('h3', '이 달 신고 기한'), h('ul', h('li', h('b', `${dayLabel(due.work)}까지`), h('span', '근로내용확인신고. 근로복지공단. 이 달에 일한 사람 기준')), h('li', h('b', `${dayLabel(due.tax)}까지`), h('span', '일용근로소득 지급명세서. 국세청 홈택스. 이 달에 돈 준 사람 기준'))),
        h('p', `지금 설계 연면적은 ${fmt.n(area, 1)}㎡. ${area <= 100 ? '건설업체 아닌 사람이 짓는 100㎡ 이하 건축은 고용보험 적용이 빠져. 그래도 산재보험은 따로야.' : '100㎡가 넘어서 직접 사람을 쓰면 고용보험 대상으로 보고 준비해.'} 가족 아닌 사람을 하루라도 쓰면 산재보험부터 근로복지공단에 물어보고 시작해.`),
        h('p', '기한 날이 쉬는 날이면 보통 다음 평일까지야. 그래도 미리 내. 세금은 추정이야. 4대 보험료는 계산에 없어. 사업자가 아닌 건축주가 세금을 떼야 하는지는 국세청 126에 물어봐. 다음 달에 돈을 주면 그 달 지급명세서에 넣어.'), refs(SOURCES.labor, CHECKED_AT)),
      all.length > 1 && h('section', h('h3', '달마다'), h('div.scroll', h('table', h('thead', h('tr', h('th', '월'), h('th.num', '일용'), h('th.num', '업체 소속'), h('th.num', '합계'))), h('tbody', all.map(([k, x]) => { const f = x.firms.reduce((s, y) => s + y.amount, 0); return h('tr', h('td', k), num(fmt.n(x.total.gross)), num(fmt.n(f)), num(fmt.n(x.total.gross + f))); }))))));
  };
  draw(); return el;
}
