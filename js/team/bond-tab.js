// 돈 지키기: 보증서 세 가지와 에스크로, 진짜인지 확인, 업체가 망했을 때
import { h, badge, btn, icon, field, fmt, note } from '../core/ui.js';
import { moneyField } from '../budget/parts.js';
import { fold, hero } from './parts.js';
import { contractOf, tradeSelect } from './pay.js';
import { tradeTasks } from './paycheck.js';
import { KINDS, ORGS, FAILED, FACTS, CHECKED_ON, bondsInit, newBond, bondWarnings } from './bonds.js';

const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
/** 이 계약이 끝나는 날. 집 전체면 사용승인일. 승인된 변경 날수를 더한다 */
function endOf(s, c) {
  const t = c.tid === 'all' ? s.tasks.filter(t => t.id === 'z_apply') : tradeTasks(s.tasks, c.tid); if (!t.length) return '';
  const e = new Date(Math.max(...t.map(x => +x.end))); e.setDate(e.getDate() + c.change.days); return fmt.iso(e);
}
export function bondTab(s) {
  const c = contractOf(s), mine = s.store.ext('bonds', bondsInit()).by[c.tid] || {}, open = s.ui.bondOpen ||= {}, x = { today: fmt.iso(new Date()), end: endOf(s, c), first: c.rows[0]?.paid || 0, lastPaid: !!c.rows.at(-1)?.paid };
  const set = (id, k, v) => s.store.setExt('bonds', o => { const b = (o.by[c.tid] ||= {})[id] ||= newBond(); b[k] = v; }, bondsInit());
  const papers = KINDS.filter(k => k.id !== 'escrow'), got = papers.filter(k => mine[k.id]?.got).length;
  const item = k => {
    const b = { ...newBond(), ...mine[k.id] }, w = bondWarnings(k.id, b, x), safe = k.id === 'escrow', id = n => `bd-${k.id}-${n}`;
    return h('details.more.t-bond', { open: !!open[k.id], ontoggle: e => { open[k.id] = e.currentTarget.open; } },
      h('summary', h('b', k.name), w.length ? badge(w.some(i => i.level === 'fail') ? 'fail' : 'warn', '봐야 해') : b.got ? h('span.t-got', safe ? '쓰는 중' : '받음') : h('span.t-cap', safe ? '안 씀' : '아직'), icon('chev', 16)),
      h('div.more-b.t-bd', h('p', k.what), h('ul.t-list', h('li', h('b', '언제 '), k.when), h('li', h('b', '얼마 '), k.how), k.end && h('li', h('b', '기한 '), k.end)),
        w.map(i => note(i.level, i.text)),
        field(safe ? '에스크로를 쓰고 있어' : '원본을 받았어', { type: 'checkbox', id: id('got'), value: b.got, onchange: v => { open[k.id] = true; set(k.id, 'got', v); } }),
        b.got && h('div.t-form', safe ? field('은행·서비스 이름', { id: id('org'), value: b.org, maxLength: 40, onchange: v => set(k.id, 'org', v.trim()) }) : field('보증기관', { id: id('org'), value: b.org, options: [['', '골라'], ...ORGS.map(o => [o.id, o.name]), ['etc', '다른 곳']], onchange: v => set(k.id, 'org', v) }),
          moneyField(id('amt'), safe ? '넣어 둔 돈' : '보증 금액', b.amount, v => set(k.id, 'amount', v), { suffix: '원', unit: 1 }),
          !safe && field('언제까지', { type: 'date', id: id('until'), value: b.until, onchange: v => set(k.id, 'until', v) }), !safe && field('증권 번호', { id: id('no'), value: b.no, maxLength: 40, onchange: v => set(k.id, 'no', v.trim()) })),
        b.got && !safe && field('조회해서 진짜인 걸 봤어', { type: 'checkbox', id: id('real'), value: b.real, onchange: v => set(k.id, 'real', v) })));
  };
  return [
    hero({ k: '받은 보증서', title: `3개 중 ${got}개`, text: '업체가 사라져도 돈을 돌려받는 장치야. 말로 "보증돼요"는 소용없어. 종이나 파일로 받아.' }),
    h('div.t-form.t-top', tradeSelect(s, c, 'bd-trade')),
    h('section', h('h2', '챙길 보증'), KINDS.map(item), h('p.t-cap', '작은 업체는 증권을 못 끊어 올 수도 있어. 그럼 먼저 주는 돈을 줄이고, 일이 끝난 만큼만 줘.')),
    h('section', h('h2', '더 알아 둘 것'),
      fold(s, 'bd-real', '보증서가 진짜인지 확인하기', h('p', '가짜 보증서가 있어. 업체가 보낸 링크 말고, 아래 주소로 직접 들어가서 조회해. 업체 이름, 받는 사람(너), 금액, 기한이 종이와 같은지 봐.'), h('ul.t-orgs', ORGS.map(o => h('li', h('div', h('b', o.name), h('p', o.check)), link(o.url, '홈페이지'))))),
      fold(s, 'bd-fail', '업체가 망하거나 사라지면', h('ol.t-fail', FAILED.map(([a, b]) => h('li', h('b', a), h('p', b)))), btn('준 돈 기록 보기', () => s.tab('pay'))),
      fold(s, 'bd-hug', 'HUG 단독주택 준공보증', h('p', '건축주를 위한 보증이야. 시공업체가 건축허가 뒤, 착공 전에 신청해. 늦으면 못 받으니 계약할 때 말해. 건축신고로 짓는 작은 집은 안 될 수 있어.'), h('p.t-cap', /콘크리트|조적/.test(s.project.house.system) ? '우리 집 뼈대는 대상에 들어갈 수 있어. 지금 조건은 HUG에 확인해.' : `철근콘크리트·벽돌 집이 대상이라고 나와 있어. 우리 집은 ${s.project.house.system}라 안 될 수 있어. HUG에 확인해.`)),
      fold(s, 'bd-facts', '확인한 자료', h('p.t-cap', `${fmt.date(fmt.parse(CHECKED_ON))}에 검색으로 확인했어. 조건은 바뀔 수 있으니 계약 전에 기관에 다시 물어봐.`), h('ul.t-list', FACTS.map(f => h('li', f.text + '. ', f.old && f.old + '. ', f.src.map(([n, u], i) => [i > 0 && ', ', link(u, n)]))))))
  ];
}
