// 내 책임: 직영 의무, 일당 계산, 매달 신고
import { h, btn, badge, field, fmt, note } from '../core/ui.js';
import { DUTIES, SOURCES } from '../data/team.js';
import { showSources } from './people.js';
import { fold, hero } from './parts.js';
import { dayTax } from './compare.js';

const YM = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
/** 인부가 올 달마다 신고할 것. 마감이 토·일이면 다음 월요일로 표시(공휴일은 따로 확인) */
export function filings(tasks) {
  const work = tasks.filter(t => !['prep', 'permit', 'approval'].includes(t.stage)); if (!work.length) return [];
  const a = new Date(Math.min(...work.map(t => +t.start))), b = new Date(Math.max(...work.map(t => +t.end))), out = [], roll = d => { while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1); return d; };
  for (let y = a.getFullYear(), m = a.getMonth(), g = 0; g < 60 && (y < b.getFullYear() || y === b.getFullYear() && m <= b.getMonth()); g++, m === 11 ? (m = 0, y++) : m++) out.push({ key: YM(new Date(y, m, 1)), y, m: m + 1, due: [['tax', '뗀 세금 내기', roll(new Date(y, m + 1, 10))], ['work', '근로내용 확인신고', roll(new Date(y, m + 1, 15))], ['slip', '지급명세서', roll(new Date(y, m + 2, 0))]] });
  return out;
}

export function dutyTab(s) {
  const self = s.mode === '직영', out = h('div.t-calc'), wage = s.ui.wage ?? 200000, days = s.ui.days ?? 7;
  const calc = () => { const w = f.wage.value(), n = f.days.value(); s.ui.wage = w; s.ui.days = n; const r = dayTax(Math.max(0, w || 0), Math.max(0, Math.floor(n || 0)));
    out.replaceChildren(h('dl', [['일당 합계', fmt.won(r.gross)], ['뗄 소득세', fmt.won(r.income)], ['뗄 지방소득세', fmt.won(r.local)], ['인부 통장으로', fmt.won(r.net)]].map(([k, v]) => h('div', h('dt', k), h('dd', v)))), h('p.t-cap', r.income ? '한꺼번에 줄 때 값이야. 고용보험료 몫은 빼지 않았어.' : '뗄 세금이 없어. 그래도 지급명세서는 내야 해.')); };
  const f = { wage: field('하루 일당', { id: 'dt-wage', type: 'number', value: wage, min: 0, step: 10000, suffix: '원', oninput: () => calc() }), days: field('일한 날', { id: 'dt-days', type: 'number', value: days, min: 0, suffix: '일', oninput: () => calc() }) }; calc();
  const months = filings(s.tasks), join = s.tasks.find(t => t.id === 'a_insure'), first = s.tasks.filter(t => ['site', 'foundation'].includes(t.stage)).sort((a, b) => a.start - b.start)[0], limit = first && new Date(first.start.getFullYear(), first.start.getMonth(), first.start.getDate() + 13);
  const tick = (id, l) => h('label.t-tick', h('input', { type: 'checkbox', id: 'fl-' + id, checked: !!s.team.filed[id], 'aria-label': l, onchange: e => { const v = e.target.checked; s.save(t => { t.filed[id] = v; }); } }));
  const src = d => d.src.length > 0 && h('details.t-law', h('summary', '법과 근거'), h('ul.t-src', d.src.map(k => SOURCES[k]).map(v => h('li', badge(v.ok ? 'ok' : 'warn', v.ok ? '확인함' : '확인 필요'), h('div', h('p', v.text), h('small', v.law))))));
  return [
    hero({ title: self ? '직영은 네가 사장이야' : '맡겨도 네 이름으로 남는 책임이 있어', text: self ? '돈을 아끼는 대신 안전, 신고, 하자를 네가 챙겨.' : '업체가 했다는 증거를 받아.' }),
    limit && h('section', h('h2', '제일 먼저 할 신고'), h('div.rows', h('label.r', h('input', { type: 'checkbox', id: 'fl-join', checked: !!s.team.filed.join, 'aria-label': '산재·고용보험 성립신고', onchange: e => { const v = e.target.checked; s.save(t => { t.filed.join = v; }); } }), h('span.r-t', h('b', '산재·고용보험 성립신고'), h('small', `${fmt.date(limit)}까지. 현장 일을 ${fmt.date(first.start)}에 시작하는 계획이고, 착공일부터 14일 안이야. 근로복지공단.${join ? ' 일정에도 있어.' : ''}`))))),
    h('section', h('h2', '챙길 것'), DUTIES.map(d => fold(s, 'du-' + d.id, d.title, h('p.t-cap', d.who), h('ul.t-list', d.do.map(x => h('li', x))), h('p', d.more), src(d)))),
    h('section', h('h2', '인부에게 직접 일당을 줄 때'),
      fold(s, 'wage', '일당에서 뗄 세금 계산', h('div.t-form', f.wage, f.days), out),
      fold(s, 'filing', '매달 신고할 것', h('p.t-cap', '일정 날짜로 만들었고, 준 달과 일한 달이 같다고 봤어. 주말은 다음 월요일로 옮겼지만 공휴일은 안 봤어.'),
        h('div.scroll', h('table.t-file', h('thead', h('tr', h('th', '일한 달'), ['뗀 세금', '근로내용', '지급명세서'].map(x => h('th', x)))), h('tbody', months.map(m => h('tr', h('th', { scope: 'row' }, `${String(m.y).slice(2)}년 ${m.m}월`), m.due.map(([k, l, d]) => h('td', h('span.t-due', tick(m.key + k, `${m.m}월 ${l}`), fmt.date(d).slice(5)))))))))),
      note('warn', '사업자가 아닌 건축주도 세금 신고를 똑같이 하는지는 공식 답을 못 찾았어. 첫 인부가 오기 전에 국세상담 126에 물어봐.')),
    h('p', btn('근거 모두 보기', showSources, { icon: 'info' }))
  ];
}
