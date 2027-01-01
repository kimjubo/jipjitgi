// 만든 안(가안·나안…)을 들고 있다가 바꿔 끼운다. 한눈에 화면과 평면 설계가 같이 쓴다. 저장칸 ext.drafts
import { derive } from '../core/model.js';
import { h } from '../core/ui.js';
import { boxOf, unitsOf, unitSummary } from '../core/units.js';
import { isComplex, useId } from '../data/uses.js';
import { clone, centerOnSite } from './geom.js';
import { readWish } from './wish.js';
import { makePlans } from './make.js';
import { thumb } from './templates-dialog.js';
export const NONE = { text: '', list: [], tag: 0 };
/** 크기 빠른 선택. 누르면 글상자에 이 문장이 들어간다 */
export const SIZES = [['원룸', 33, '33㎡ 원룸, 욕실 1개'], ['투룸', 59, '59㎡ 방 2개, 욕실 1개, 남향 거실'], ['방 셋', 84, '84㎡ 방 3개, 욕실 2개, 남향 거실'], ['방 넷', 120, '120㎡ 방 4개, 욕실 2개, 남향 거실, 드레스룸']];
export const nameOf = i => '가나다라'[i] + '안';
const count = (d, ...t) => d.floors.flatMap(f => f.rooms).filter(r => t.includes(r.type)).length;
/** 집과 가게 수 한 줄. 예: 집 6채, 가게 2칸 */
export const unitLine = d => { const s = unitSummary(unitsOf(d)); return [s.homes.length && `집 ${s.homes.length}채`, s.shops.length && `가게 ${s.shops.length}칸`].filter(Boolean).join(', '); };
export const summary = (d, house) => house && isComplex({ house }) ? `${d.floors.length}층, ${unitLine(d)}` : `${d.floors.length}층, 방 ${count(d, 'bed', 'master', 'study')}, 욕실 ${count(d, 'bath')}`;

/** 문장 → 안. {plans, why:[글], got, unknown} */
export async function makeFrom(project, text, hint = '') {
  const { TEMPLATES } = await import('../data/templates.js'), { wish, got, unknown } = readWish(text, hint); let r = makePlans(project, wish, TEMPLATES);
  if (!r.plans.length && wish.py && wish.py < 12 && !wish.kind && !wish.use && (wish.rooms || 1) < 2) { r = makePlans(project, { ...wish, rooms: 0, kind: 'shelter' }, TEMPLATES); if (r.plans.length) r.why.unshift('아주 작은 집이라 농촌체류형 쉼터 견본으로 만들었어. 보일러 자리가 없어서 난방은 전기 필름이야.'); }
  return { ...r, got, unknown };
}
const key = H => JSON.stringify([H.floors.map(f => [f.rooms.map(r => [r.type, r.name, r.x, r.y, r.w, r.h]), f.openings.map(o => [o.kind, o.style, o.x, o.y, o.w, o.h, o.sill || 0, o.flip || 0])]), H.roof.type]);
/** 만든 안을 남긴다. 지금 집이 어느 안인지는 house.draft 에 적어서 되돌리기와 같이 움직이게 한다 */
export const keep = (store, plans, text = '') => store.setExt('drafts', o => { o.text = text; o.tag = Date.now(); o.list = plans.map((v, i) => ({ name: nameOf(i), score: v.score.total, area: v.area, miss: v.miss, shear: !!v.shear, house: clone(v.house) })); }, NONE);
export const tagOf = (store, i) => store.ext('drafts', NONE).tag + ':' + i;
/** 지금 집은 몇 번째 안인가(고쳤어도). 어느 안도 아니면 -1 */
export function current(store) { return store.ext('drafts', NONE).list.findIndex((_, i) => store.project.house.draft === tagOf(store, i)); }
/** 지금 집이 쓰던 안에서 달라졌나 */
export function touched(store) { const v = store.ext('drafts', NONE).list[current(store)]; return !!v && key(v.house) !== key(store.project.house); }
/** i번째 안으로 바꾼다. 마감·뼈대는 지금 집 것을 살린다. 손으로 고친 것이 있었으면 true */
export function use(store, i) {
  const v = store.ext('drafts', NONE).list[i]; if (!v) return false; const lost = touched(store) || (current(store) < 0 && !store.project.meta.sample);
  store.update(p => { const now = p.house, whole = isComplex(v) || useId(p) !== useId(v), film = f => /필름/.test(f.heating || ''); p.house = { ...clone(v.house), draft: tagOf(store, i) }; if (!whole) p.house.system = now.system; if (!whole) p.house.finishes = { ...now.finishes, heating: film(v.house.finishes) || film(now.finishes) ? v.house.finishes.heating : now.finishes.heating }; if (derive(p).warnings.some(w => /대지/.test(w.msg))) centerOnSite(p); }, `${v.name}으로 바꾸기`);
  if (!!store.ext('engineering', {}).st?.innerShear !== v.shear) store.setExt('engineering', e => { e.st = { ...e.st, innerShear: v.shear }; }, {}); // 안벽도 버텨야 서는 안은 구조 설정까지 함께 켠다
  return lost;
}
/** 작은 평면 그림. 2층이면 나란히 */
export function picture(house, site) { const d = derive({ site, house, meta: {}, ext: {} }), fs = d.floors.filter(f => f.rooms.length).slice(0, 2); return { d, el: h('div.th', { class: 'n' + fs.length, html: fs.map(f => thumb(f, boxOf(d))).join('') }) }; }
