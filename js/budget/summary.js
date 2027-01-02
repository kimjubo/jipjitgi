// 예산 첫 화면: 총액, 큰 묶음 막대, 계산 조건, 안쪽 화면으로 가는 줄
import { h, btn, icon, field, segmented, note, fmt, modal, group, row } from '../core/ui.js';
import { settled } from '../core/settle.js';
import { stageOf } from '../data/stages.js';
import { compareModes } from '../engine/cost.js';
import { fold, ask } from '../work/pages.js';
import { bar, budgetRows, moneyInput } from './parts.js';
import { monthName } from './cash.js';

/** 공사 단계 묶음 → 화면 이름, 속에 든 것 */
const BUNDLE = { 골조: ['뼈대', '땅 파기, 기초, 골조, 지붕'], '설비·단열': ['창·전기·단열', '창문, 배관, 전기, 단열재'], 마감: ['마감', '외벽, 욕실, 바닥, 주방'], 마무리: ['마당', '정화조, 배수, 포장, 울타리'], soft: ['설계·신고·세금', '공사 밖에 드는 돈'], reserve: ['예비비', '예상 못 한 돈'] };
const bundleOf = g => g.kind === 'reserve' ? 'reserve' : g.kind !== 'direct' || !BUNDLE[stageOf(g.id).group] ? 'soft' : stageOf(g.id).group;
const mustHire = s => s.cost.units?.homes ? '여러 집이 사는 건물이라 크기와 상관없이 등록된 건설사에 맡겨야 해' : null;
const sumOf = list => list.reduce((a, g) => a + g.withVat, 0);

export function summaryTab(s) {
  const { cost, b, d } = s, chg = s.change, tiny = d.areas.gross > 0 && d.areas.gross <= 33;
  const hero = h('section.b-hero', h('p', cost.units ? '다 지을 때까지' : '집 다 지을 때까지'), h('strong', fmt.man(cost.total)),
    h('p.b-sub', '추정이라 견적을 받으면 바뀌어. 땅값은 빼고, 부가세와 예비비는 넣었어.'),
    chg.count > 0 && h('p.b-sub', `설계변경 ${chg.count}건을 더하면 `, h('b', fmt.man(cost.total + chg.amount)), chg.days ? `, ${Math.abs(chg.days)}일 ${chg.days < 0 ? '당겨져' : '늦어져'}. ` : '. ', h('a', { href: '#team' }, '업체에서 보기')),
    b.ledger.length ? btn('쓴 돈 적기', () => s.to('ledger'), { kind: 'primary' }) : btn('업체 견적 받기', () => s.leave('team'), { kind: 'primary' }));
  return [hero, tiny && note('info', '33㎡ 이하 작은 집은 평당 값이 크게 나와. 정화조나 수도처럼 크기와 상관없는 돈이 그대로 들어가서야. 안 쓰는 품목은 자재에서 0원으로 고쳐.'),
    h('div.b-cols', h('div', where(s), other(s)), h('div', manage(s), settings(s)))];
}

/* ---------- 어디에 드나 ---------- */
function where(s) {
  const { cost, ui } = s, map = new Map(); for (const g of budgetRows(cost)) { const k = bundleOf(g); (map.get(k) || map.set(k, []).get(k)).push(g); }
  const list = [...map].map(([k, gs]) => ({ k, gs, sum: sumOf(gs) })).filter(x => x.sum > 0).sort((x, y) => (x.k === 'reserve') - (y.k === 'reserve') || y.sum - x.sum), max = Math.max(...list.map(x => x.sum));
  const face = x => [h('span.b-bt', h('b', BUNDLE[x.k][0]), h('small', BUNDLE[x.k][1])), h('span.b-bv', fmt.man(x.sum)), icon('chev', 16), bar(x.sum, max, x.k === 'soft' || x.k === 'reserve' ? 'soft' : '')];
  return h('section.b-where', h('h2', '어디에 드나'), h('div.rows', list.map(x => {
    if (x.gs.length === 1) return h('button.b-bun', { type: 'button', onclick: () => openGroup(s, x.gs[0].id) }, face(x));
    const el = h('details', { open: ui.open.has(x.k) }, h('summary.b-bun', face(x)), h('div.b-in', x.gs.map(g => row({ title: g.name, value: fmt.man(g.withVat), onclick: () => openGroup(s, g.id) }))));
    el.addEventListener('toggle', () => el.open ? ui.open.add(x.k) : ui.open.delete(x.k)); return el;
  })));
}

/** 묶음 하나의 속. 공사비는 큰 품목, 나머지는 금액을 고칠 수 있는 항목 */
function openGroup(s, id) {
  const box = h('div.v-budget.b-dlg'), first = budgetRows(s.cost).find(g => g.id === id); let open = '';
  const paint = () => {
    const { cost } = s.now(), g = budgetRows(cost).find(x => x.id === id); if (!g) return; const at = document.activeElement?.id;
    const top = h('p.b-big', fmt.man(g.withVat), h('small', `총액의 ${g.withVat < cost.total * .01 ? '1% 아래' : fmt.n(g.withVat / cost.total * 100) + '%'}`));
    if (g.kind === 'direct') box.replaceChildren(top, h('p.b-cap', `자재 ${fmt.man(g.material)}, 시공 ${fmt.man(g.labor)}, 부가세 ${fmt.man(g.withVat - g.amount)}`),
      group('큰 돈부터', [...g.items].sort((x, y) => y.amount - x.amount).slice(0, 6).map(i => row({ title: i.name, value: fmt.man(i.amount) }))), h('a.btn', { href: '#materials' }, `품목 ${g.items.length}개 단가 고치기`));
    else box.replaceChildren(top, h('p.b-cap', g.kind === 'reserve' ? '비율은 계산 조건에서 바꿔.' : '줄을 누르면 근거가 나오고, 견적을 받으면 금액을 고칠 수 있어.'), h('div.rows', g.items.map(i => item(i))), g.withVat - g.amount > 1 && h('p.b-cap', `여기에 부가세 ${fmt.man(g.withVat - g.amount)}을 더했어.`));
    if (at) document.getElementById(at)?.focus({ preventScroll: true });
  }, again = settled(paint);
  const item = i => {
    const put = fn => { s.save(fn); again(); };
    const el = h('details.b-item', { open: open === i.id }, h('summary', h('span.r-t', h('b', i.name), i.edited && h('small', '직접 고친 값')), h('span.r-v', fmt.man(i.amount)), icon('chev', 16)),
      h('div', h('p', i.basis.replace(/\.$/, ''), '. ', i.sure ? '정해진 계산식대로야.' : i.edited ? `처음 추정은 ${fmt.man(i.base)}.` : /추정/.test(i.basis) ? '' : '추정값이야.'), i.fixed ? h('p', fmt.won(i.amount)) : editor(i, put)));
    el.addEventListener('toggle', () => { if (el.open) open = i.id; else if (open === i.id) open = ''; }); return el;
  };
  const editor = (i, put) => first.kind === 'reserve' ? null : h('div.b-edit', h('div.ctl', moneyInput('bi-' + i.id, i.name + ' 금액', i.amount, v => put(x => { if (v == null) delete x.over[i.id]; else x.over[i.id] = v; })), h('span.suf', '원')), i.edited && btn('추정값으로 되돌리기', () => put(x => { delete x.over[i.id]; })));
  paint(); modal({ title: first.name, body: box, actions: [{ label: '완료', value: null }] }).then(again.stop);
}

/* ---------- 계산 조건 ---------- */
function settings(s) {
  const { cost, b, d } = s, o = cost.options, set = (k, v) => s.save(x => { x[k] = v; });
  const pct = (title, key, hint, max, value = b[key]) => row({ title, value: value + '%', onclick: async () => { const f = field(title, { type: 'number', min: 0, max, value, suffix: '%', hint }); if (await ask(title, f)) set(key, Math.min(max, Math.max(0, f.value() || 0))); } });
  const flip = (title, key, hint) => field(title, { id: 'b-' + key, type: 'checkbox', value: b[key], hint, onchange: v => set(key, v) });
  const area = `세금 기준 면적 ${o.limit}㎡. ${o.x ? (o.taxed ? `세금 내는 몫 ${Math.round(o.taxed * 100)}%(가게·큰 집)` : '집마다 모두 이하') : `지금 집은 ${o.small ? '이하' : '초과'}`}.`;
  return group('계산 조건', [
    row({ title: '누가 짓나', value: o.mode === '직영' ? '내가 직접' : '업체에 맡김', onclick: () => whoBuilds(s) }),
    pct('예비비', 'contingency', '처음 짓는 직영이면 15% 권장', 50, o.contingency),
    o.mode === '직영' ? pct('세금계산서 받는 시공비', 'invoice', '시공비 중 업체에 맡긴 몫. 여기에만 부가세 10%가 붙어', 100) : pct('업체 관리비와 이윤', 'ohp', '견적서의 일반관리비와 이윤을 더한 비율', 40),
    row({ title: '지역', value: b.region || o.region || '수도권', onclick: async () => { const f = field('지역', { value: b.region, options: [['', `주소대로 (${o.region || '주소 없음, 수도권으로'})`], '수도권', '비수도권'], hint: area }); if (await ask('지역', f)) set('region', f.value()); } }),
    d.areas.gross > 0 && d.areas.gross <= 33 && flip('담장·대문·잔디도 같이', 'yard', '작은 집은 처음에 빼 놨어. 보도블록과 외부등도 들어가'),
    !o.x && flip('농촌주택개량사업에 뽑힘', 'rural', d.areas.gross > 150 ? '150㎡ 이하만 돼' : '취득세 최대 280만원 감면'),
    s.project.site.landCategory === '임야' && field('보전산지야', { id: 'b-forest', type: 'checkbox', value: b.reserveForest, hint: '토지이음에서 확인', onchange: v => set('reserveForest', v) })]);
}

/** 직영이냐 도급이냐: 고르기와 견주어 보기를 한 창에서 */
function whoBuilds(s) {
  const box = h('div.v-budget.b-dlg');
  const paint = () => {
    const n = s.now(), o = n.cost.options, { contract: c, self } = compareModes(n.project, n.d, n.boq), g = (x, id) => x.groups.find(q => q.id === id)?.amount || 0, diff = self ? c.total - self.total : 0, no = !o.selfOk;
    const rows = [['자재', x => x.material], ['시공', x => x.labor], ['업체 관리비·이윤', x => x.options.mode === '도급' ? g(x, 'manage') : 0], ['현장관리인·식대·공구', x => x.options.mode === '직영' ? g(x, 'manage') : 0], ['설계·신고·보험', x => x.indirect - g(x, 'manage')], ['세금', x => x.taxes], ['예비비', x => x.contingency]];
    box.replaceChildren(...[no ? note('warn', `${mustHire(n) || `연면적 ${fmt.m2(n.d.areas.gross)}. 200㎡를 넘으면 업체에 맡겨야 해`}. 건설사업자 등록증을 확인하고 계약해.`) : segmented([['직영', '내가 직접'], ['도급', '업체에 맡김']], o.mode, v => { s.save(x => { x.mode = v; }); paint(); }, '짓는 방식'),
      self && h('p', diff > 0 ? `직접 지으면(직영) 맡길 때(도급)보다 ${fmt.man(diff)} 적게 나와. 대신 약 ${self.months}개월 동안 현장을 네가 지키고, 잘못 지은 책임도 네가 져. 실수 한 번이면 차이가 사라져.` : `직접 짓는 게 ${fmt.man(-diff)} 더 들어. 맡기는 게 나아.`),
      h('div.scroll', h('table', h('thead', h('tr', h('th', '항목'), self && h('th.num', '직접'), h('th.num', '맡김'))), h('tbody', rows.map(([t, f]) => h('tr', h('td', t), self && h('td.num', f(self) ? fmt.man(f(self)) : '-'), h('td.num', f(c) ? fmt.man(f(c)) : '-'))), h('tr.b-sum', h('td', '합계'), self && h('td.num', fmt.man(self.total)), h('td.num', fmt.man(c.total)))))),
      h('div.b-duty', [['잘못 지었을 때', '팀마다 따로 따져야 해', '시공사 한 곳. 하자보증을 계약서에 넣어'], ['사람이 다치면', '네가 사업주. 산재보험 신고부터', '시공사가 사업주'], ['네 시간', '거의 매일 현장', '중요한 날과 돈 줄 때']].map(([t, a, z]) => h('div', h('b', t), self && h('p', h('span', '직접 '), a), h('p', h('span', '맡김 '), z)))),
      Object.keys(n.b.over || {}).length > 0 && h('p.b-cap', '직접 고친 금액은 양쪽에 똑같이 들어가.')].filter(Boolean));
  };
  paint(); modal({ title: '누가 짓나', body: box, actions: [{ label: '완료', value: null, kind: 'primary' }] });
}

/* ---------- 다른 숫자, 안쪽 화면 ---------- */
function other({ cost, ui }) {
  const u = cost.units, l = cost.land;
  return fold(ui.open, 'other', `평당 ${fmt.man(cost.perPyeong)}`, h('div.b-plain',
    row({ title: '평당 공사비만', sub: '업체 견적과 비교할 값. 부가세 별도', value: fmt.man(cost.buildPerPyeong) }),
    u && (u.homes ? row({ title: '집마다 평균', sub: `집 ${u.homes}채, 평균 ${fmt.m2(u.homeArea / u.homes)}${u.shops ? `. 가게는 평당 ${fmt.man(u.shopPyeong)}` : ''}. 바닥면적대로 나눔`, value: fmt.man(u.perHome) }) : row({ title: '가게 한 칸 평균', sub: `가게 ${u.shops}칸, 평균 ${fmt.m2(u.shopArea / u.shops)}. 바닥면적대로 나눔`, value: fmt.man(u.perShop) })),
    l.price > 0 && row({ title: '땅까지 더하면', sub: `땅 ${fmt.man(l.price)}, 땅 취득세 ${fmt.man(l.tax)}`, value: fmt.man(cost.total + l.total) }),
    cost.liftYear > 0 && row({ title: '엘리베이터 유지비', sub: '점검·보험·전기 추정. 총액에는 첫해만', value: `한 해 ${fmt.man(cost.liftYear)}` })));
}
function manage(s) {
  const { b, cost, flow } = s, spent = b.ledger.reduce((a, r) => a + r.amount, 0), peak = flow.length ? flow.reduce((a, m) => m.amount > a.amount ? m : a) : null, loan = b.loan?.amount;
  return group('돈 챙기기', [
    row({ icon: 'edit', title: '쓴 돈', sub: spent ? `총액의 ${fmt.n(spent / cost.total * 100)}%` : '쓸 때마다 적어 둬', value: spent ? fmt.man(spent) : '', onclick: () => s.to('ledger') }),
    row({ icon: 'cal', title: '달마다 필요한 돈', sub: peak && `제일 큰 달은 ${monthName(peak.key)}`, value: peak && fmt.man(peak.amount), onclick: () => s.to('flow') }),
    row({ icon: 'down', title: '돈 줄이기', sub: '바꾸면 얼마인지, 줄이면 안 되는 것', onclick: () => s.to('save') }),
    row({ icon: 'won', title: '대출', sub: loan ? '매달 갚을 돈과 공사 중 이자' : '얼마까지, 매달 얼마', value: loan ? fmt.man(loan) : '', onclick: () => s.to('loan') })]);
}
