// "어떤 집이 필요해?" 글상자 → 안 여러 개 → 골라서 평면 설계로. 첫 화면의 시작점이다.
import { boxOf } from '../core/units.js';
import { h, btn, fmt, icon, modal, note, row, toast } from '../core/ui.js';
import { SIZES, NONE, nameOf, makeFrom, keep, use, current, touched, picture, summary } from '../plan/drafts.js';
import { USES, useId } from '../data/uses.js';
import { SCORE_NOTE } from '../plan/score.js';
import { blank } from './advise.js';

/** 종류마다 바로 눌러 볼 문장. 단독주택은 크기 고르기(SIZES)를 그대로 쓴다 */
const TRY = { duplex: [['두 집 나란히', '땅콩집']], multi: [['3층', '다가구주택 3층'], ['2층', '다가구주택 2층'], ['원룸 열 집', '다가구 원룸 10개']], villa: [['4층', '빌라 4층'], ['3층', '빌라 3층'], ['여덟 집', '빌라 8세대']],
  shophouse: [['3층', '상가주택 3층'], ['4층', '상가주택 4층'], ['가게 두 칸', '상가주택 가게 2칸']], shopvilla: [['5층', '상가 딸린 빌라 5층'], ['4층', '상가 딸린 빌라 4층'], ['3층', '상가 딸린 빌라 3층']], shop: [['카페 2층', '카페 건물 2층'], ['사무실 4층', '사무실 건물 4층'], ['가게 세 칸', '상가 건물 가게 3칸']] };
const PH = { house: '예: 30평 단층, 방 3, 욕실 2, 남향 거실, 안방 드레스룸', duplex: '예: 땅콩집 75평', multi: '예: 다가구 3층, 원룸 10개', villa: '예: 빌라 4층, 층마다 두 집, 방 3', shophouse: '예: 1층 상가, 2층 3층 집', shopvilla: '예: 상가 딸린 빌라 4층, 가게 2칸', shop: '예: 카페 건물 2층' };

/** → {el, stop()} */
export function needBox({ store, go, mine }) {
  let dead = false, busy = false; const old = store.ext('drafts', NONE); let kind = useId(store.project), auto = ''; const out = h('div.n-out', { 'aria-live': 'polite' });
  const text = h('textarea', { id: 'need', rows: 2, maxlength: 300, placeholder: PH.house, value: old.text, oninput: mark, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); run(); } } });
  const chip = (t, ...kids) => h('button', { type: 'button', dataset: { t }, onclick: () => { text.value = auto = t; run(); } }, kids), quick = h('div.n-quick', { role: 'group', 'aria-label': '빠른 선택' });
  /* 무엇을 지을까: 글상자 안 작은 단추. 누르면 종류 목록 창이 뜬다 */
  const kindName = h('span'), kindBtn = h('button.btn.k-btn', { type: 'button', title: '건물 종류 바꾸기', onclick: kinds }, kindName, icon('chev', 14));
  function kinds() {
    const body = h('div'), groups = [...new Set(Object.values(USES).map(u => u.group))], close = () => body.closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    body.replaceChildren(...groups.map(g => h('section.group', h('h2', g), h('div.rows', Object.entries(USES).filter(([, u]) => u.group === g).map(([k, u]) => { const r = row({ title: u.name, sub: `${u.desc.replace(/\.$/, '')}. ${u.sale}`, current: k === kind, icon: k === kind ? 'check' : null, onclick: () => { close(); choose(k); } }); r.dataset.use = k; return r; })))));
    modal({ title: '무엇을 지을까?', body, actions: [] });
  }
  function drawKind() {
    kindName.textContent = USES[kind].name.replace(/\(.*\)/, ''); text.placeholder = PH[kind];
    quick.replaceChildren(...(kind === 'house' ? SIZES.map(([l, m2, t]) => chip(t, h('b', l), h('span', fmt.py(m2, 0)))) : TRY[kind].map(([l, t]) => chip(t, h('b', l))))); mark();
  }
  /** 고르면 바로 그 종류 안을 만든다. 단독주택은 크기를 고르게 둔다 */
  function choose(k) { const was = kind; kind = k; if (!text.value.trim() || text.value === auto || was !== k) text.value = auto = k === 'house' ? '' : USES[k].name.replace(/\(.*\)/, ''); drawKind(); if (k === 'house') text.focus(); else run(); }
  const make = btn('평면 만들기', () => run(), { kind: 'primary' });
  function mark() { quick.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === text.value))); }
  async function run() {
    if (busy) return; if (!text.value.trim()) { text.focus(); return toast(kind === 'house' ? '어떤 집인지 적거나 크기를 골라' : '어떤 건물인지 적거나 아래에서 골라'); } busy = true; make.disabled = true; mark(); out.replaceChildren(h('p.mute', '여러 안을 그려 보고 살기 불편한 건 빼는 중'));
    await new Promise(r => setTimeout(r, 40)); let r; try { r = await makeFrom(store.project, text.value, kind); } catch (e) { console.error(e); r = { plans: [], why: ['만들다가 오류가 났어. 조건을 바꿔서 다시 해 봐.'], unknown: [] }; } busy = false; make.disabled = false; if (dead) return;
    const made = r.plans.length && useId(r.plans[0]); if (made && made !== kind) { kind = made; drawKind(); } // 글에 적은 종류가 먼저다
    if (r.plans.length) keep(store, r.plans, text.value); show(r); out.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
  function pick(i) {
    const lost = use(store, i); if (!store.project.ext.start) store.setExt('start', o => Object.assign(o, { answers: blank(store.project), zoneUnknown: true, zoneGuess: store.project.site.zone })); // 땅은 아직 예시 값이라 할 일에 남긴다
    toast(`${nameOf(i)}으로 시작. ${lost ? '전에 그린 집은 되돌리기로 살릴 수 있어' : '이제 말이나 손으로 고쳐'}`); go('plan');
  }
  function show(r = {}) {
    const o = store.ext('drafts', NONE), L = r.plans && !r.plans.length ? [] : o.list, cur = current(store), moved = touched(store); if (!L.length) { out.replaceChildren(...(r.why?.length ? [note('warn', r.why.map(t => h('p', t)))] : [])); return; }
    out.replaceChildren(h('div.n-head', h('h2', `${L.length}가지로 그려 봤어`), h('p.mute', '마음에 드는 걸 눌러. 나중에 얼마든지 고칠 수 있어.'), r.unknown?.length ? h('p.mute', `못 알아들은 말은 빼고 만들었어: ${r.unknown.join(', ')}`) : '', r.why?.length ? h('p.mute', r.why.join(' ')) : ''),
      h('div.n-list', L.map((v, i) => { const { d, el } = picture(v.house, store.project.site), b = d.footprint.length && boxOf(d); return h('button', { type: 'button', 'aria-pressed': String(i === cur), onclick: () => pick(i) }, el, h('span.n-t', h('b', v.name), h('em', `${v.score}점`)), h('span', `${fmt.area(v.area)}, ${summary(d, v.house)}`), h('small', `가로 ${fmt.n(b.w / 1000, 1)}m, 세로 ${fmt.n(b.h / 1000, 1)}m`), v.miss.length ? h('span.no', v.miss.slice(0, 2).join('. ')) : h('span.yes', '말한 조건에 다 맞아'), i === cur ? h('span.mute', moved ? '지금 이 안을 고쳐 쓰는 중' : '지금 쓰는 안') : ''); })),
      h('p.mute', SCORE_NOTE + ' 초안이라 건축사 확인이 필요해.'));
  }
  const el = h('section.n-need', h('label', { htmlFor: 'need' }, h(mine ? 'h2' : 'h1', mine ? '다른 안도 볼래?' : '어떤 집을 지을까?')), h('p.n-lead', mine ? '지금 집은 그대로 있어. 안을 눌러야 바뀌어.' : '한 줄만 적어. 평면, 3D, 비용까지 그려 줄게.'), h('div.n-form', text, h('div.n-bar', kindBtn, make)), quick, out); drawKind(); show();
  return { el, stop() { dead = true; } };
}
