// node test/uses-cost.mjs — 건물 종류별 물량·공사비·공정·구조·단열: 세대 수를 따라가는지, 가게·공용에 온돌·주방이 없는지, 값이 상식 범위인지
import assert from 'assert';
import { TEMPLATES } from '../js/data/templates.js'; import { useId, useOf } from '../js/data/uses.js'; import { defaultProject, derive } from '../js/core/model.js';
import { computeBOQ } from '../js/engine/boq.js'; import { complexOf } from '../js/engine/boq/complex.js'; import { computeCost, compareModes } from '../js/engine/cost.js'; import { computeSchedule, summarize } from '../js/engine/schedule.js';
import { checkStructure, members } from '../js/engine/structure.js'; import { checkEnergy, heatLoad, limitsOf } from '../js/engine/energy.js'; import { parkingFor, permitPath } from '../js/engine/rules.js'; import { bookSheets } from '../js/export/book.js';
const near = (a, b, e, t) => assert(Math.abs(a - b) <= e, `${t}: ${a} != ${b}`), clean = (v, t) => JSON.stringify(v, (k, x) => { assert(!(typeof x === 'number' && !Number.isFinite(x)), `${t} ${k} 숫자 아님`); if (typeof x === 'string') assert(!/NaN|undefined|Infinity/.test(x), `${t} ${k} ${x}`); return x; });
const SELL = /세요|습니다|하십시오|[\u{1F300}-\u{1FAFF}]/u, list = TEMPLATES.filter(t => useId({ house: t.house }) !== 'house'); assert(list.length >= 6, '견본 부족'); const seen = new Set();
for (const t of list) for (const sys of ['철근콘크리트', '조적', '목구조', '경량철골']) {
  const p = defaultProject(); p.house = structuredClone(t.house); const own = p.house.system === sys; p.house.system = sys; const d = derive(p), x = complexOf(p, d), b = computeBOQ(p, d), c = computeCost(p, d, b), q = id => b.find(i => i.id === id)?.qty || 0, T = `${t.id}/${sys}`, S = computeSchedule(p, d), has = id => S.some(k => k.id === id);
  seen.add(x.use); [b, c, S, members(p, d), checkStructure(p, d), checkEnergy(p, d), heatLoad(p, d)].forEach(v => clean(v, T)); for (const i of b) { assert(i.qty > 0 && i.price >= 0 && i.labor >= 0, T + i.id); assert(!SELL.test(i.tip + i.formula), T + i.id); }
  // 집마다 하나씩
  for (const id of ['kc-faucet', 'kc-hood', 'kc-cooktop', 'ht-boiler', 'pl-manifold', 'el-panel', 'el-erv', 'cx-intercom', 'doorlock']) assert.equal(q(id), x.nh, `${T} ${id}`);
  assert(q('ht-manifold') >= x.nh && q('ht-manifold') <= x.homes.reduce((s, u) => s + u.floors.length, 0), T + ' 분배기'); assert.equal(q('sn-toilet'), x.homes.reduce((s, u) => s + u.baths, 0), T + ' 집 변기'); assert(q('kc-sink') <= x.nh * 3.6 + .01 && q('kc-sink') >= x.nh * 1.5, T + ' 싱크'); assert.equal(q('cx-parkline'), parkingFor(p, d).cars, T + ' 주차'); assert.equal(q('cx-water'), x.nh + x.ns, T); assert.equal(q('cx-mailbox'), x.nh + x.ns, T);
  // 가게·공용에는 온돌·마루가 없다
  assert(q('fn-floor') <= x.homeArea && q('fl-mortar') * 20 <= x.homeArea * 1.15 + 1, T + ' 온돌 넓이'); if (!x.nh) for (const id of ['ht-pipe', 'fl-mortar', 'kc-sink', 'fn-floor', 'ht-gas']) assert(!q(id), T + id);
  assert.equal(q('cx-shoppanel'), x.ns, T); assert.equal(q('cx-shopsign'), x.ns, T); assert.equal(q('cx-stairrail') + q('fu-stairrail') >= 0, true); if (x.nh + x.ns > 1) assert(q('cx-party') > 0, T + ' 경계벽');
  if (x.piloti.area > .5) { assert(q('cx-pilcol') > 0 && q('cx-pilins') > 0 && q('cx-pilceil') > 0, T + ' 필로티'); assert.equal(has('fr_pil'), sys === '철근콘크리트', T); }
  // 비용: 도급만, 간접비·세금 합, 집마다 얼마
  assert.equal(c.options.mode, x.self ? '직영' : '도급', T); assert.equal(!!compareModes(p, d, b).self, x.self, T); assert.equal(permitPath(p, d).selfBuild.ok, x.self, T + ' 법규 화면과 직접 시공 판정'); near(c.direct + c.indirect + c.taxes + c.contingency, c.total, 5, T); near(c.units.perHome * x.nh + c.units.perShop * x.ns, c.total, 5, T + ' 나눈 값'); near(c.groups.reduce((s, g) => s + g.withVat, 0), c.total, 5, T);
  const at = i => c.groups.flatMap(g => g.items).find(k => k.id === i)?.amount || 0, tax = (x.shopArea + x.homes.filter(u => u.area > c.options.limit).reduce((s, u) => s + u.area, 0)) / (x.homeArea + x.shopArea); near(at('rural'), at('acq') / .028 * .002 * tax, 5, T + ' 농특세'); if (!x.self) near(at('ohp') + at('ohp-free'), c.direct * .15, 5, T + ' 이윤');
  const py = c.buildPerPyeong / 1e4, all = c.perPyeong / 1e4; assert(py > 300 && py < 900, `${T} 평당 공사비 ${py}`); assert(all > 500 && all < 1400, `${T} 평당 전체 ${all}`);
  // 공정
  const mo = summarize(S).buildDays / 30.4; near(c.months, mo, .051, T + ' 개월'); near(q('tmp-toilet') - .5, mo, 1.3, T + ' 임대 개월'); const ids = new Set(S.map(k => k.id)); assert.equal(ids.size, S.length, T); assert(S.every(k => k.deps.every(i => ids.has(i))), T + ' 끊긴 작업'); assert(!S.some(k => SELL.test(k.tip + k.name)), T);
  assert.equal(has('n_noise'), x.homes.some(u => u.rooms.some(r => r.f.index > 0)), T); assert.equal(has('x_kit'), x.nh > 0, T); assert.equal(has('x_shop'), x.ns > 0, T); assert.equal(has('z_fire'), x.strict, T); if (!x.self) assert(S.find(k => k.id === 'p_quote').name.includes('종합건설사'), T);
  // 구조·단열
  const st = checkStructure(p, d), en = checkEnergy(p, d), pil = x.piloti.area > .5; assert(!st.some(r => SELL.test(r.why + r.fix)), T); if (pil) { assert.equal(st.some(r => r.id === 'piloti'), sys === '철근콘크리트', T); assert.equal(st.some(r => r.id === 'piloti-sys' && r.status === 'fail'), sys !== '철근콘크리트', T); if (sys === '철근콘크리트') assert(!st.some(r => r.id === 'cant-' + d.floors[1].id), T + ' 필로티를 내민 바닥으로 봄'); }
  const H = heatLoad(p, d); assert.equal(H.homes, x.nh, T); assert.equal(H.units.length, x.nh + x.ns, T); if (x.nh) assert(H.boiler > 10 && H.boiler < 40, `${T} 보일러 ${H.boiler}`); if (sys === '철근콘크리트') for (const climate of ['중부1', '중부2', '남부', '제주']) { const z = structuredClone(p); z.site.climate = climate; const bad = checkEnergy(z, d).filter(r => r.status === 'fail'); assert(!bad.length, T + climate + bad.map(r => r.title + r.value)); }
  assert.equal(limitsOf(p).wall < .17 + 1e-9 || !/villa/.test(x.use), true, T);
  if (own) { bookSheets(p, d); console.log(`${t.id} ${useOf(p).name} ${d.areas.gross.toFixed(0)}㎡ 집${x.nh}·가게${x.ns} | 평당 공사비 ${Math.round(py)}만, 부대비·세금까지 ${Math.round(all)}만 | 집마다 ${Math.round(c.units.perHome / 1e4)}만 | 공사 ${mo.toFixed(1)}개월 | ${st.filter(r => r.status === 'fail').map(r => r.title).join(', ') || '구조 못 쓰는 것 없음'}${en.some(r => r.status === 'fail') ? ' | 단열 부족' : ''}`); }
}
console.log('종류별 검사 통과', [...seen].join(', '));
