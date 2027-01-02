// '조건으로 만들기' 창: 한 문장이나 칸 → 안 4개 비교 → 적용. 계산은 make.js, 문장 읽기는 wish.js
import { boxOf } from '../core/units.js';
import { h, btn, fmt, field, note, more, icon } from '../core/ui.js';
import { clone } from './geom.js';
import { MAX_FLOORS } from '../core/model.js';
import { thumb } from './templates-dialog.js';
import { WISH, readWish } from './wish.js';
import { makePlans } from './make.js';
import { SCORE_NOTE } from './score.js';
import { keep as keepDrafts, tagOf } from './drafts.js';
import { USES, useId } from '../data/uses.js';
import { unitLine } from './drafts.js';
import { scoreBars, scoreWhy } from './score-view.js';
const SAMPLE = '32평 단층 방 3 욕실 2 남향 거실, 안방 드레스룸';
const sample = use => !use || use === 'house' ? SAMPLE : use === 'duplex' ? '땅콩집 75평' : `${USES[use].name.replace(/\(.*\)/, '')} ${use === 'shop' ? 2 : 3}층`;
let keep = { text: '', wish: { ...WISH } }; // 창을 닫았다 열어도 적은 조건 유지

/** 고르면 집을 바꾼다. onDone(안) */
export async function openMake({ store, commit, onDone }) {
  let list = []; try { list = (await import('../data/templates.js')).TEMPLATES || []; } catch (e) { console.warn('견본 없음', e.message); }
  let pick = useId(store.project); if (!keep.text && !keep.wish.use && pick !== 'house') keep.wish.use = pick; if (keep.wish.use) pick = keep.wish.use; const many = () => !!W().use;
  const dlg = h('dialog.modal.wide'), close = () => { dlg.close(); dlg.remove(); }, form = h('div.mkform'), out = h('div.mkout', { 'aria-live': 'polite' }), heard = h('p.sub', { role: 'status' }), W = () => keep.wish;
  const opts = (cur, list) => { const o = [[0, '상관없음'], ...list]; return o.some(v => String(v[0]) === String(cur)) ? o : [...o, [cur, String(cur)]]; }, set = (k, num) => v => { W()[k] = num ? Number(v) || 0 : v; };
  const text = h('textarea', { id: 'mk-text', rows: 2, placeholder: '예: ' + sample(pick), value: keep.text, oninput: () => read() });
  function read() { keep.text = text.value; const r = readWish(text.value, pick); keep.wish = r.wish; hear(r); fields(); }
  function hear(r) { heard.replaceChildren(...(!keep.text.trim() ? ['문장으로 적으면 아래 칸이 채워져. 칸만 골라도 돼.'] : [r.got.length ? `읽은 조건: ${r.got.join(', ')}. ` : '읽은 조건이 없어. 아래 칸에서 골라. ', r.unknown.length ? h('b', `못 알아들은 말: ${r.unknown.join(', ')}`) : null].filter(Boolean))); }
  const box = h('div.mkf'); let extra = false;
  function fields() { const w = W(); box.replaceChildren(...[
    field('무엇을 지을까', { id: 'mk-use', value: w.use || 'house', options: Object.entries(USES).map(([k, u]) => [k, u.name]), onchange: v => { pick = v; text.placeholder = '예: ' + sample(v); W().use = v === 'house' ? '' : v; if (!many()) Object.assign(W(), { homes: 0, per: 0, shops: 0, piloti: false }); fields(); box.querySelector('#mk-use').focus(); } }),
    field('평수', { type: 'number', id: 'mk-py', value: w.py || '', min: 0, max: 300, step: 1, inputmode: 'decimal', placeholder: '상관없음', suffix: '평', onchange: set('py', true) }),
    field('층', { id: 'mk-fl', value: w.floors, options: opts(w.floors, [1, 2, 3, 4, 5].slice(0, MAX_FLOORS).map(n => [n, n + '층'])), onchange: set('floors', true) }),
    many() && USES[w.use].homes[1] > 2 && field('집 수', { id: 'mk-homes', value: w.homes, options: opts(w.homes, [2, 3, 4, 6, 8, 10, 12].filter(n => n <= USES[w.use].homes[1]).map(n => [n, n + '채'])), onchange: set('homes', true) }),
    many() && USES[w.use].shops[1] > 0 && field('가게 수', { id: 'mk-shops', value: w.shops, options: opts(w.shops, [1, 2, 3, 4].map(n => [n, n + '칸'])), onchange: set('shops', true) }),
    w.use !== 'shop' && field(many() ? '방(한 집)' : '방', { id: 'mk-rm', value: w.rooms, options: opts(w.rooms, [1, 2, 3, 4, 5].map(n => [n, n + '개'])), onchange: set('rooms', true) }),
    w.use !== 'shop' && field(many() ? '욕실(한 집)' : '욕실', { id: 'mk-ba', value: w.baths, options: opts(w.baths, [1, 2, 3].map(n => [n, n + '개'])), onchange: set('baths', true) }),
    Object.assign(more('조건 더 고르기', h('div.mkf', [field('거실 방향', { id: 'mk-fc', value: w.face, options: [['', '남향(기본)'], ['E', '동향'], ['W', '서향'], ['N', '북향']].concat(w.face === 'S' ? [['S', '남향']] : []), onchange: set('face') }),
    field('모양', { id: 'mk-sh', value: w.shape, options: [['', '상관없음'], ['ㄱ자', 'ㄱ자'], ['ㄷ자', 'ㄷ자(마당집)']], onchange: set('shape') }),
    h('div.mkc', [['dress', '안방 드레스룸'], ['study', '서재'], ['easy', '휠체어로 다니기'], ['fit', '지금 땅에 맞추기']].filter(v => !many() || v[0] === 'fit' || v[0] === 'easy').map(([k, l]) => field(l, { type: 'checkbox', id: 'mk-' + k, value: w[k], onchange: set(k) })))])), { id: 'mk-more', open: extra, ontoggle: e => { extra = e.target.open; } })].filter(Boolean)); }
  function run() {
    const inp = box.querySelector('#mk-py'); W().py = Math.max(0, Number(inp.value) || 0); out.replaceChildren(h('p.loading', '만드는 중')); go.disabled = true;
    setTimeout(() => { let r; try { r = makePlans(store.project, W(), list); } catch (e) { console.error(e); r = { plans: [], why: ['만들다가 오류가 났어. 조건을 바꿔서 다시 해 봐.'] }; } go.disabled = false; go.classList.toggle('primary', !r.plans.length); show(r); }, 30);
  }
  let plans = [];
  function show({ plans: made, why }) { plans = made;
    if (!plans.length) { out.replaceChildren(note('warn', why.map(t => h('p', t)))); return; }
    const lost = keep.text.trim() ? readWish(keep.text, pick).unknown : [], full = plans.filter(v => !v.miss.length).length;
    out.replaceChildren(h('div.mkh', h('h3', { tabindex: -1 }, `안 ${plans.length}개`), h('p.sub', full === plans.length ? '모두 조건에 맞아.' : full ? `조건에 다 맞는 안은 ${full}개야. 나머지는 못 맞춘 걸 적어 놨어.` : '조건에 다 맞는 안은 없어. 못 맞춘 걸 적어 놨어.')), lost.length ? h('p.sub', `못 알아들은 말은 빼고 만들었어: ${lost.join(', ')}`) : '', why.length ? h('p.sub', why.join(' ')) : '',
      h('div.mks', plans.map((v, i) => card(v, i))), h('p.sub', '방은 침실·안방·서재를 셌어. ' + SCORE_NOTE + ' 견본을 규칙으로 고친 초안이라 건축사 확인이 필요해.'));
    out.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function card(v, i) { const d = v.d, r = d.floors.flatMap(f => f.rooms), n = (...t) => r.filter(q => t.includes(q.type)).length, name = '가나다라'[i] + '안';
    return h('article.mk', h('div.th', { class: 'n' + Math.min(2, d.floors.length), html: d.floors.slice(0, 2).map(f => thumb(f, boxOf(d))).join('') }), h('h4', name, h('b', `${v.score.total}점`)), h('p.sub', `${fmt.area(v.area)}, ${d.floors.length}층, ${v.house.use && v.house.use !== 'house' ? unitLine(d) : `방 ${n('bed', 'master', 'study')}, 욕실 ${n('bath')}`}, ${fmt.n(v.size[0] / 1000, 1)}×${fmt.n(v.size[1] / 1000, 1)}m`),
      h('div.mkm', v.miss.length ? v.miss.map(t => h('p.no', t)) : h('p.yes', '말한 조건에 다 맞아')), btn('이 안으로 바꾸기', () => use(v, name), { kind: i ? '' : 'primary' }),
      h('details.why', h('summary', '바꾼 것과 점수 까닭', icon('chev', 16)), h('ul.mkl', v.changes.map(t => h('li', t))), scoreBars(v.score), scoreWhy(v.score)));
  }
  function use(v, name) { close(); keepDrafts(store, plans, keep.text); commit(`조건으로 만든 ${name}`, (_, p) => { p.house = { ...clone(v.house), draft: tagOf(store, plans.indexOf(v)) }; }); if (v.shear) store.setExt('engineering', o => { o.st = { ...o.st, innerShear: true }; }, {}); onDone(v); } // 안벽도 버텨야 서는 안은 구조 설정까지 함께 켠다
  const go = btn('평면 만들기', run, { kind: 'primary' }); hear(keep.text ? readWish(keep.text, pick) : { got: [], unknown: [] }); fields();
  form.append(h('div.field', h('label', { htmlFor: 'mk-text' }, '어떤 집이 좋아?'), text), heard, box, h('div.row', go, btn('예시 넣기', () => { text.value = sample(pick); read(); })));
  dlg.append(h('header', h('h3', '조건으로 평면 만들기'), btn('', close, { icon: 'x', kind: 'ghost', title: '닫기' })), h('div.body', form, out)); dlg.addEventListener('cancel', e => { e.preventDefault(); close(); }); dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  dlg.setAttribute('class', 'modal wide pl-dialog pl-make'); (document.querySelector('.v-plan') || document.body).append(dlg); dlg.showModal(); return close;
}
