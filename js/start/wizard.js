// 땅과 예산 넣기: 세 가지를 묻고 땅·예산·뼈대만 채운다. 평면은 첫 화면의 '어떤 집이 필요해?'가 맡는다(need.js).
import { h, btn, field, note, fmt, toast } from '../core/ui.js';
import { SYSTEMS } from '../core/model.js';
import { REGIONS, REGION_ORDER, GUESS_ZONE, blank, applyAnswers, climateOf } from './advise.js';
const SYS = { 목구조: '나무 뼈대에 단열재를 채워. 공구로 혼자 다룰 수 있는 자재가 많아', 철근콘크리트: '거푸집에 콘크리트를 부어. 단단하지만 장비와 전문 인력이 꼭 필요해', 경량철골: '얇은 철 뼈대. 곧고 벌레 걱정이 적지만 쇠로 열이 새기 쉬워', 조적: '벽돌을 쌓아. 지진에 약해서 보강 설계가 중요해' };
const TITLES = ['집 짓는 데 쓸 돈은?', '땅은 어디야?', '뼈대는 뭘로 할까?'];
const price = w => '약 ' + fmt.man(Math.round(w / 1e6) * 1e6);

export function openWizard({ host, store, M, snap }) {
  const a = { ...blank(store.project), ...(store.ext('start', {}).answers || {}) }; let step = 0;
  const head = h('h3'), body = h('div.body'), foot = h('footer'), bar = h('i'), prog = h('div.w-prog', { 'aria-hidden': 'true' }, bar);
  const dlg = h('dialog.modal.wide.w-dlg', { 'aria-label': '땅과 예산 넣기' }), close = () => { dlg.close(); dlg.remove(); };
  dlg.append(h('header', head, btn('', close, { icon: 'x', kind: 'ghost', title: '닫기' })), prog, body, foot);
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });

  const choices = (opts, cur, on, label) => h('div.w-opts', { role: 'group', 'aria-label': label }, opts.map(([v, l, sub]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => { on(v); draw(); body.querySelector(`[aria-label="${label}"] [aria-pressed=true]`)?.focus(); } }, h('b', l), sub && h('span', sub))));

  const pages = [
    () => {
      const none = !a.budget, out = h('output.w-big'), sub = h('p'), need = snap?.cost?.total || 0, show = () => { out.textContent = a.budget ? fmt.man(a.budget) : '아직 몰라'; sub.textContent = !need ? '' : !a.budget ? `지금 평면 예상은 ${price(need)}이야.` : a.budget >= need ? `지금 평면 예상 ${price(need)}. 이 돈이면 돼.` : `지금 평면 예상 ${price(need)}. ${price(need - a.budget)} 모자라. 평수를 줄이거나 마감을 낮춰야 해.`; };
      const r = h('input', { type: 'range', min: .5, max: 8, step: .1, value: (a.budget || need || 3e8) / 1e8, 'aria-label': '예산(억원)', oninput: e => { a.budget = Math.round(+e.target.value * 10) * 1e7; k.input.checked = false; show(); } }), k = field('아직 몰라', { type: 'checkbox', value: none, onchange: v => { a.budget = v ? 0 : Math.round(+r.value * 10) * 1e7; show(); } }); show();
      return [out, r, k, sub, h('p.mute', '땅값은 빼고 생각해. 설계비, 세금, 예비비까지 넣은 돈이야. 단가는 추정값이라 예산 화면에서 고칠 수 있어.')];
    },
    () => {
      const reg = REGIONS[a.sido], zones = Object.keys(M.rules?.ZONES || { [GUESS_ZONE]: 1 }), z = M.rules?.ZONES?.[a.zone], cl = climateOf(a);
      return [h('div.w-form',
        field('시·도', { options: [['', '아직 몰라'], ...REGION_ORDER], value: a.sido, onchange: v => { a.sido = v; a.sub = ''; draw(); } }),
        Array.isArray(reg) && field('시·군', { options: [['', '골라'], ...reg.map(([l], i) => [i, l])], value: a.sub, onchange: v => { a.sub = v; draw(); } }),
        field('용도지역(땅의 쓰임새)', { options: [['', '아직 몰라'], ...zones], value: a.zone, onchange: v => { a.zone = v; draw(); } }),
        field('주소가 어디로 끝나?', { options: [['', '아직 몰라'], '동', '읍', '면'], value: a.admin, onchange: v => { a.admin = v; } }),
        field('땅 넓이', { type: 'number', value: a.sitePy, min: 20, max: 3000, step: 1, suffix: '평', hint: '비우면 지금 땅 크기를 그대로 써', onchange: v => { a.sitePy = v > 0 ? v : ''; } })),
        z ? (z.house === 'no' ? note('fail', `${a.zone}: ${z.note}`) : h('p', `${a.zone}: 땅의 ${z.bcr}%까지 덮을 수 있어. ${z.note}.`)) : h('p', '용도지역은 ', h('a', { href: 'https://www.eum.go.kr', target: '_blank', rel: 'noopener noreferrer' }, '토지이음'), `에서 주소를 넣으면 나와. 모르면 ${store.project.meta.sample ? GUESS_ZONE : store.project.site.zone}으로 가정하고 할 일에 적어 둘게.`),
        cl && h('p.mute', `단열 지역은 ${cl}로 넣을게. 시·군 구분은 바뀔 수 있으니 건축사와 확인해.`)];
    },
    () => [choices(Object.entries(SYSTEMS).map(([k, v]) => [k, v.label, SYS[k]]), a.system, v => { a.system = v; }, '구조'), h('p.mute', '직접 짓기엔 경량목구조가 자재 다루기 쉬운 편이야. 나중에 바꿔도 물량과 비용이 다시 계산돼.')]
  ];
  function apply() { store.update(p => applyAnswers(p, a, null, M), '땅과 예산'); close(); toast('넣었어. 평면은 그대로야'); }
  function draw() {
    const last = step === 2; head.textContent = TITLES[step]; bar.style.width = (step + 1) / 3 * 100 + '%'; body.replaceChildren(...pages[step]().filter(Boolean));
    foot.replaceChildren(...[h('span.w-n', `질문 ${step + 1} / 3`), step > 0 && btn('이전', () => { step--; draw(); head.focus(); }), btn(last ? '적용' : '다음', () => { document.activeElement?.blur(); if (last) return apply(); step++; draw(); head.focus(); }, { kind: 'primary' })].filter(Boolean));
  }
  head.tabIndex = -1; draw(); host.append(dlg); dlg.showModal(); body.querySelector('[aria-pressed=true]')?.focus();
  return () => { if (dlg.isConnected) close(); };
}
