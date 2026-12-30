// 공사끼리 부딪히는 자리: 한 줄(매뉴얼 단계에서도 같이 씀)과 전체 목록 탭
import { h, btn, badge, note, segmented, fmt } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { STAGES, stageOf } from '../data/stages.js';
import { clashLeft, clashRows, isLate } from './clash.js';
import { when } from './logic.js';
const ui = { show: 'left', open: new Set(), just: new Set() }; // 다시 그려도 펼친 줄은 그대로. just=방금 누른 것(남은 것 목록에서 바로 사라지면 되돌릴 수 없다)

/** onMark(id, 'yes'|'na'), onMemo(id, 글) */
export function clashRow(c, e, { started, onMark, onMemo }) {
  const r = e.clash?.[c.id] || {}, late = isLate(c, e, started), warn = c.auto?.st === 'warn', b = (v, l) => h('button', { type: 'button', dataset: { r: v }, 'aria-pressed': String(r.ok === v), onclick: () => { ui.just.add(c.id); onMark(c.id, v); } }, l);
  const state = r.ok === 'yes' ? badge('ok', '확인함') : r.ok === 'na' ? badge('info', '해당 없음') : [warn && badge('warn', '걸림'), late && badge('fail', '날짜 지남')];
  return h('details.b-clash' + (r.ok ? '.done' : ''), { dataset: { key: c.key }, tabIndex: -1, open: ui.open.has(c.id), ontoggle: ev => { ev.target.open ? ui.open.add(c.id) : ui.open.delete(c.id); } },
    h('summary', h('span', h('b', c.title), h('small', `${c.by} 전까지${started && c.due ? ` (${fmt.date(c.due)})` : ''}`)), state),
    h('div.in', h('p.who', h('span', '같이 볼 사람 '), h('b', c.who.join(' + '))), h('p', c.check),
      c.auto && h('div.auto.' + c.auto.st, h('b', warn ? '앱이 찾은 것' : c.auto.st === 'ok' ? '앱이 본 결과' : '우리 집 숫자'), c.auto.lines.length > 1 ? h('ul', c.auto.lines.map(l => h('li', l))) : h('p', c.auto.lines[0]), h('small', '앱이 도면에 어림으로 놓은 자리 기준. 현장에서 다시 재.')),
      h('dl.b-hints', h('div' + (c.danger ? '.stop' : ''), h('dt', '안 하면'), h('dd', c.risk))),
      h('div.pf', b('yes', '확인했어'), b('na', '해당 없음'), r.at && h('small', when(r.at))),
      h('input.memo', { type: 'text', value: r.memo || '', placeholder: '정한 것, 잰 값, 말한 사람', 'aria-label': c.title + ' 메모', onchange: ev => onMemo(c.id, ev.target.value.trim()) })));
}

export function clashPane(list, o) {
  if (!list.length) return note('info', '평면이 있어야 우리 집에 맞는 것만 골라 줘. ', h('button.b-link', { type: 'button', onclick: o.toPlan }, '평면 그리러 가기'));
  const el = h('div.b-clashes');
  const draw = () => {
    const e = o.ext(), left = clashLeft(list, e), found = list.filter(c => c.auto?.st === 'warn'), rows = ui.show === 'left' ? list.filter(c => left.includes(c) || ui.just.has(c.id)) : ui.show === 'found' ? found : list, late = left.filter(c => isLate(c, e, o.started));
    el.replaceChildren(...[h('p.b-mute.b-lead', '업체마다 자기 일만 봐서, 두 공사가 만나는 자리는 아무도 안 봐. 날짜 전에 네가 둘을 같이 불러서 확인해.'),
      late.length > 0 && note('fail', `벌써 시작했을 공사 ${late.length}개를 아직 확인 안 했어. 덮기 전인지부터 봐.`),
      h('div.b-cbar', segmented([['left', `남은 것 ${left.length}`], ['found', `앱이 찾은 것 ${found.length}`], ['all', `전체 ${list.length}`]], ui.show, v => { ui.show = v; ui.just.clear(); draw(); }, '볼 항목'), btn('표로 저장', () => saveFile(`${o.name}_공사끼리_부딪힘_${fmt.iso(new Date())}.csv`, csv(clashRows(list, o.ext())), 'text/csv'), { icon: 'down' })),
      !rows.length && h('p', ui.show === 'left' ? '다 확인했어. 평면을 바꾸면 여기부터 다시 봐.' : '앱이 볼 수 있는 자리에서는 걸린 게 없어. 나머지는 현장에서 봐.'),
      ...STAGES.filter(s => rows.some(c => c.stage === s.id)).map(s => { const g = rows.filter(c => c.stage === s.id); return h('section', h('div.b-sech', h('h3', stageOf(s.id).name), h('button.b-link', { type: 'button', onclick: () => o.toStage(s.id) }, '매뉴얼 보기')), g.map(c => clashRow(c, e, o))); }),
      !o.started && h('p.b-mute', '공정표에서 시작일을 정하면 항목마다 날짜가 나와.')].filter(Boolean));
  };
  draw(); return el;
}
