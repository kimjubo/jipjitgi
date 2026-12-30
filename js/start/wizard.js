// 시작 도우미: 다섯 가지를 묻고 견본을 골라 적용한다.
import { h, btn, icon, field, badge, note, segmented, fmt, toast } from '../core/ui.js';
import { SYSTEMS, PYEONG } from '../core/model.js';
import { REGIONS, REGION_ORDER, PY_BY_FAMILY, BEDS_BY_FAMILY, GUESS_ZONE, blank, applyAnswers, climateOf, recommend, estimator } from './advise.js';
import { planSVG } from './hero.js';
const SYS = { 목구조: '나무 뼈대에 단열재를 채워. 공구로 혼자 다룰 수 있는 자재가 많아', 철근콘크리트: '거푸집에 콘크리트를 부어. 단단하지만 장비와 전문 인력이 꼭 필요해', 경량철골: '얇은 철 뼈대. 곧고 벌레 걱정이 적지만 쇠로 열이 새기 쉬워', 조적: '벽돌을 쌓아. 지진에 약해서 보강 설계가 중요해' };
const TITLES = ['몇 명이 살아?', '얼마나 크게 지을까?', '집 짓는 데 쓸 돈은?', '땅은 어디야?', '뼈대는 뭘로 할까?', '너한테 맞는 집'];
const price = w => '약 ' + fmt.man(Math.round(w / 1e6) * 1e6);

const mon = m => `${fmt.n(m, 0)}개월`;

export function openWizard({ host, store, M }) {
  const a = { ...blank(store.project), ...(store.ext('start', {}).answers || {}) }; let step = 0, rows = null, pick = 0;
  const est = estimator(store.project, M), head = h('h3'), body = h('div.body'), foot = h('footer'), bar = h('i'), prog = h('div.w-prog', { 'aria-hidden': 'true' }, bar);
  const dlg = h('dialog.modal.wide.w-dlg', { 'aria-label': '시작 도우미' }), close = () => { dlg.close(); dlg.remove(); };
  dlg.append(h('header', head, btn('', close, { icon: 'x', kind: 'ghost', title: '닫기' })), prog, body, foot);
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });

  const choices = (opts, cur, on, label) => h('div.w-opts', { role: 'group', 'aria-label': label }, opts.map(([v, l, sub]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => { on(v); draw(); body.querySelector(`[aria-label="${label}"] [aria-pressed=true]`)?.focus(); } }, h('b', l), sub && h('span', sub))));

  const fits = won => { const r = est.within(a, won); return r ? `이 돈으로는 ${fmt.n(r.py, 1)}평 견본까지.` : '이 돈에 맞는 견본은 없어.'; };

  const pages = [
    () => [choices([1, 2, 3, 4, 5].map(n => [n, n === 5 ? '5명 이상' : n + '명', `침실 ${BEDS_BY_FAMILY[n]}개쯤`]), a.family, v => { a.family = v; if (!a.pyTouched) a.py = PY_BY_FAMILY[v]; }, '가족 수'), h('p.mute', '자주 자고 가는 부모님이나 손님이 있으면 한 명 더 쳐.')],
    () => {
      const out = h('output.w-big'), sub = h('p'), show = () => { const m = a.py * PYEONG, e = est.near(a); out.textContent = `${a.py}평`; sub.replaceChildren(`${fmt.m2(m, 0)}. 주차칸(2.5×5m) ${Math.round(m / 12.5)}개 넓이.`, e?.cost ? ` 제일 가까운 견본(${fmt.n(e.py, 1)}평)을 지으면 ${price(e.cost)}${e.months ? `, 공사는 ${mon(e.months)}쯤` : ''}. 땅과 뼈대를 고르면 조금 달라져.` : '', m > 200 ? h('strong', ' 200㎡를 넘어서 직접 시공이 안 되고 건설회사에 맡겨야 해.') : ''); };
      const r = h('input', { type: 'range', min: 8, max: 70, step: 1, value: a.py, 'aria-label': '원하는 크기(평)', oninput: e => { a.py = +e.target.value; a.pyTouched = true; show(); } }); show();
      return [out, r, sub, h('h4', '몇 층으로?'), segmented([[0, '상관없어'], [1, '1층'], [2, '2층']], a.floors, v => { a.floors = v; draw(); }, '층수'), h('p.mute', '1층은 계단이 없어 늙어서도 편하고 혼자 짓기 쉬워. 2층은 땅을 덜 덮지만 구조 확인과 높은 곳 작업이 늘어.')];
    },
    () => {
      const none = !a.budget, out = h('output.w-big'), sub = h('p'), e = est.near(a), need = e?.cost || 0, py = e ? `${fmt.n(e.py, 1)}평 견본` : '', show = () => { out.textContent = a.budget ? fmt.man(a.budget) : '아직 몰라'; sub.textContent = !need ? '' : !a.budget ? `${py}이 ${price(need)}. 이 숫자로 시작해도 돼.` : a.budget >= need ? `${py} 예상 ${price(need)}. 이 돈이면 돼.` : `${py} 예상 ${price(need)}. ${price(need - a.budget)} 모자라. ${fits(a.budget)}`; };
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
    () => [choices(Object.entries(SYSTEMS).map(([k, v]) => [k, v.label, SYS[k]]), a.system, v => { a.system = v; }, '구조'), h('p.mute', '직접 짓기엔 경량목구조가 자재 다루기 쉬운 편이야. 나중에 바꿔도 물량과 비용이 다시 계산돼.')],
    () => {
      if (!rows) { body.setAttribute('aria-busy', 'true'); setTimeout(() => { rows = recommend(store.project, a, M); pick = 0; body.removeAttribute('aria-busy'); if (step === 5) draw(); }, 30); return [h('p.mute', '견본마다 법규와 비용을 따져 보는 중')]; }
      if (!rows.length) return [note('warn', '추천할 견본을 못 불러왔어. 땅 정보만 적용하고 평면은 직접 그려도 돼.')];
      return [h('div.w-recs', { role: 'group', 'aria-label': '추천 평면' }, rows.map((r, i) => h('button', { type: 'button', 'aria-pressed': String(i === pick), onclick: () => { pick = i; draw(); body.querySelectorAll('.w-recs button')[i]?.focus(); } },
        h('div.w-plan', planSVG(r.d)), h('b', r.t.name), h('span', `${fmt.n(r.py, 1)}평, ${r.floors}층, 침실 ${r.beds}, 욕실 ${r.baths}`), r.cost && h('span', price(r.cost) + (r.months ? `, 공사 ${mon(r.months)}쯤` : '')), h('span.w-notes', r.notes.map(([k, t, v]) => badge(k, v ? `${t} ${fmt.man(Math.round(v / 1e6) * 1e6)}` : t)))))),
        !store.project.meta.sample && note('warn', '지금 그려 둔 평면이 이 집으로 바뀌어. 위쪽 되돌리기로 돌아올 수 있어.')];
    }
  ];
  function apply(house) {
    store.update(p => applyAnswers(p, a, house, M), '시작 도우미'); close();
    toast(house ? `${rows[pick].t.name}으로 시작. 평면은 마음껏 고쳐` : '땅 정보만 넣었어. 평면은 그대로야');
  }
  function draw() {
    const last = step === 5; head.textContent = TITLES[step]; bar.style.width = (step + 1) / 6 * 100 + '%'; body.replaceChildren(...pages[step]().filter(Boolean));
    foot.replaceChildren(...[h('span.w-n', last ? '추천' : `질문 ${step + 1} / 5`), step > 0 && btn('이전', () => { step--; rows = null; draw(); head.focus(); }), last && btn('평면은 두고 땅만 적용', () => apply(null), { kind: 'ghost' }),
      last ? btn('이 집으로 시작', () => apply(rows[pick].t.house), { kind: 'primary', disabled: !rows?.length }) : btn(step === 4 ? '추천 보기' : '다음', () => { document.activeElement?.blur(); step++; rows = null; draw(); head.focus(); }, { kind: 'primary' })].filter(Boolean));
  }
  head.tabIndex = -1; draw(); host.append(dlg); dlg.showModal(); body.querySelector('[aria-pressed=true]')?.focus();
  return () => { if (dlg.isConnected) close(); };
}
