// "어떤 집이 필요해?" 글상자 → 안 여러 개 → 골라서 평면 설계로. 첫 화면의 시작점이다.
import { h, btn, fmt, note, toast } from '../core/ui.js';
import { SIZES, NONE, nameOf, makeFrom, keep, use, current, touched, picture, summary } from '../plan/drafts.js';
import { SCORE_NOTE } from '../plan/score.js';
import { blank } from './advise.js';

/** → {el, stop()} */
export function needBox({ store, go }) {
  let dead = false, busy = false; const old = store.ext('drafts', NONE), out = h('div.n-out', { 'aria-live': 'polite' });
  const text = h('textarea', { id: 'need', rows: 2, maxlength: 300, placeholder: '예: 30평 단층, 방 3, 욕실 2, 남향 거실, 안방 드레스룸', value: old.text, oninput: mark, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); run(); } } });
  const quick = h('div.n-quick', { role: 'group', 'aria-label': '크기 빠른 선택' }, SIZES.map(([l, m2, t]) => h('button', { type: 'button', dataset: { t }, onclick: () => { text.value = t; run(); } }, h('b', l), h('span', `${m2}㎡, ${fmt.py(m2, 0)}`)))), make = btn('평면 만들기', () => run(), { kind: 'primary' });
  function mark() { quick.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === text.value))); }
  async function run() {
    if (busy) return; if (!text.value.trim()) { text.focus(); return toast('어떤 집인지 적거나 크기를 골라'); } busy = true; make.disabled = true; mark(); out.replaceChildren(h('p.mute', '여러 안을 그려 보고 살기 불편한 건 빼는 중'));
    await new Promise(r => setTimeout(r, 40)); let r; try { r = await makeFrom(store.project, text.value); } catch (e) { console.error(e); r = { plans: [], why: ['만들다가 오류가 났어. 조건을 바꿔서 다시 해 봐.'], unknown: [] }; } busy = false; make.disabled = false; if (dead) return;
    if (r.plans.length) keep(store, r.plans, text.value); show(r); out.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
  function pick(i) {
    const lost = use(store, i); if (!store.project.ext.start) store.setExt('start', o => Object.assign(o, { answers: blank(store.project), zoneUnknown: true, zoneGuess: store.project.site.zone })); // 땅은 아직 예시 값이라 할 일에 남긴다
    toast(`${nameOf(i)}으로 시작. ${lost ? '전에 그린 집은 되돌리기로 살릴 수 있어' : '이제 말이나 손으로 고쳐'}`); go('plan');
  }
  function show(r = {}) {
    const o = store.ext('drafts', NONE), L = r.plans && !r.plans.length ? [] : o.list, cur = current(store), moved = touched(store); if (!L.length) { out.replaceChildren(...(r.why?.length ? [note('warn', r.why.map(t => h('p', t)))] : [])); return; }
    out.replaceChildren(h('div.n-head', h('h2', `안 ${L.length}개. 마음에 드는 걸 눌러`), r.unknown?.length ? h('p.mute', `못 알아들은 말은 빼고 만들었어: ${r.unknown.join(', ')}`) : '', r.why?.length ? h('p.mute', r.why.join(' ')) : ''),
      h('div.n-list', L.map((v, i) => { const { d, el } = picture(v.house, store.project.site), b = d.footprint.length && d.floors[0].bbox; return h('button', { type: 'button', 'aria-pressed': String(i === cur), onclick: () => pick(i) }, el, h('span.n-t', h('b', v.name), h('em', `${v.score}점`)), h('span', `${fmt.area(v.area)}`), h('span', `${summary(d)}, ${fmt.n(b.w / 1000, 1)}×${fmt.n(b.h / 1000, 1)}m`), v.miss.length ? h('span.no', v.miss.slice(0, 2).join('. ')) : h('span.yes', '말한 조건에 다 맞아'), i === cur ? h('span.mute', moved ? '지금 이 안을 고쳐 쓰는 중' : '지금 쓰는 안') : ''); })),
      h('p.mute', SCORE_NOTE + ' 초안이라 건축사 확인이 필요해.'));
  }
  const el = h('section.n-need', h('label', { htmlFor: 'need' }, h('h1', '어떤 집이 필요해?')), h('div.n-form', text, make), quick, out); mark(); show();
  return { el, stop() { dead = true; } };
}
