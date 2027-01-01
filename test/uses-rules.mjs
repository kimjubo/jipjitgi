// 건물 종류별 법규·서류·팀 검사. node test/uses-rules.mjs
import assert from 'node:assert/strict';
import { defaultProject, derive } from '../js/core/model.js';
import { TEMPLATES } from '../js/data/templates.js';
import { USES, isComplex } from '../js/data/uses.js';
import { checkRules, permitPath, parkingNeed, parkingFor, parkingLayout } from '../js/engine/rules.js';
import { useFacts, legalUse, unitText, floorUse } from '../js/engine/uses-rules.js';
import { capacity, pick } from '../js/site/capacity.js';
import { docContext, judgeDocs } from '../js/data/docs.js';
import { EXPERTS, LEVEL, expertFor, kindQuestions } from '../js/data/team.js';
import { LAWS } from '../js/data/laws.js';
import { MINE } from '../js/law/mine.js';
import { FAQ } from '../js/ask/faq.js';

const clone = structuredClone, make = (id, f) => { const p = defaultProject(); p.house = clone(TEMPLATES.find(t => t.id === id).house); Object.assign(p.site, { zone: '제2종일반주거지역', admin: '동', eupmyeon: false, sewer: '공공하수도' }); f?.(p); return p; };
const look = p => { const d = derive(p), rules = checkRules(p, d), pp = permitPath(p, d); return { p, d, pp, rules, rule: id => rules.find(r => r.id === id), docs: judgeDocs(docContext(p, d, pp, {})), F: useFacts(p, d) }; };
const doc = (x, id) => x.docs.find(o => o.id === id), polite = /(습니다|세요|십시오|해요|예요)/, emoji = /\p{Extended_Pictographic}/u;
const ids = ['nut2', 'multi10', 'villa6', 'shophouse3', 'shophouse4', 'shopvilla5', 'cafe2', 'office4'], X = Object.fromEntries(ids.map(id => [id, look(make(id))]));

// 1. 모든 종류: 결과 모양, 말투, 중복 id
for (const [id, x] of Object.entries(X)) {
  assert(isComplex(x.p), id); assert.equal(new Set(x.rules.map(r => r.id)).size, x.rules.length, id + ' 규칙 id 겹침');
  for (const r of x.rules) { for (const k of ['id', 'group', 'title', 'why', 'fix', 'law', 'asOf']) assert(r[k], `${id} ${r.id} ${k}`); assert(['ok', 'warn', 'fail', 'info'].includes(r.status)); assert(['checked', 'known'].includes(r.src), `${id} ${r.id} src ${r.src}`);
    const t = [r.title, r.value, r.limit, r.why, r.fix].join(' '); assert(!polite.test(t) && !emoji.test(t), `${id} ${r.id} 말투: ${t}`); assert(!/undefined|NaN|Infinity|null/.test(t), `${id} ${r.id} 빈 값: ${t}`); }
  assert.equal(new Set(x.docs.map(o => o.id)).size, x.docs.length, id + ' 서류 id 겹침');
  for (const o of x.docs) { const t = [o.title, o.why, o.tip, ...(o.need || [])].join(' '); assert(['need', 'maybe', 'no'].includes(o.state) && o.why && o.title, `${id} ${o.id}`); assert(!polite.test(t) && !/undefined|NaN/.test(t), `${id} ${o.id} ${t}`); }
  assert.equal(x.rule('use-fit').status, 'ok', id); assert.equal(x.pp.type, '건축허가', id);
  for (const e of EXPERTS) { const q = expertFor(e, { project: x.p, d: x.d, path: x.pp, self: false, works: 3e8, fill: false, big: '', c: () => 1e6, t: () => 1e6 }); assert(LEVEL[q.level] && q.why && !/undefined|NaN/.test(q.why + q.ask), `${id} ${e.id}`); }
  assert(kindQuestions(x.p, x.d, x.pp).length >= 2, id);
}

// 2. 직접 시공과 감리
for (const id of ['nut2', 'multi10', 'villa6', 'shophouse3', 'shopvilla5', 'office4']) assert.equal(X[id].pp.selfBuild.ok, false, id + ' 직접 시공');
assert.equal(X.cafe2.pp.selfBuild.ok, true, '200㎡ 이하 일반 가게는 직접 가능');
for (const id of ['nut2', 'multi10', 'villa6', 'shophouse4', 'shopvilla5', 'cafe2']) assert.equal(X[id].pp.designated, true, id + ' 지정 감리');
assert.equal(X.office4.pp.designated, false);

// 3. 주차. 주택건설기준 27조, 주차장법 시행령 별표 1
assert.deepEqual([40, 50, 51, 150, 151, 250, 300].map(parkingNeed), [0, 0, 1, 1, 1, 2, 3], '단독주택 함수는 그대로');
{ const p = defaultProject(), d = derive(p); assert.equal(parkingFor(p, d).cars, parkingNeed(d.areas.gross)); }
assert.equal(parkingFor(X.multi10.p, X.multi10.d).cars, 7, '60㎡ 이하 10집 × 0.7'); assert.equal(parkingFor(X.villa6.p, X.villa6.d).cars, 6);
{ const P = parkingFor(X.shopvilla5.p, X.shopvilla5.d); assert.equal(P.parts.length, 2); assert(Math.abs(P.cars - P.parts.reduce((s, q) => s + q.n, 0)) <= 1.01); }
assert.equal(parkingFor(X.office4.p, X.office4.d).cars, 2, '436㎡ ÷ 200');
{ const L = parkingLayout(X.villa6.p, X.villa6.d); assert(L.under.length > 0 && L.need === 6); }

// 4. 크기 한도(2026-11-12 시행 별표 1)
for (const u of ['duplex', 'multi', 'villa', 'shophouse', 'shopvilla']) assert.deepEqual([USES[u].homeFloors, USES[u].homeArea], [4, 1000], u);
assert.equal(X.villa6.F.homeFloors, 3, '필로티 층은 안 센다'); assert.equal(X.shopvilla5.rule('use-floors').status, 'ok');
{ const p = make('villa6', q => { q.house.use = 'multi'; }), x = look(p); assert.equal(x.pp.fire.k === 'need' && /다세대/.test(x.pp.fire.why), false); assert(/다가구/.test(legalUse(p, x.d))); }
{ const x = look(make('villa6', q => { q.house.use = 'shop'; })); assert.notEqual(x.rule('use-fit').status, 'ok', '종류와 평면이 안 맞으면 알려 준다'); }

// 5. 구조와 소방
for (const id of ['multi10', 'villa6', 'shopvilla5']) { assert.equal(X[id].rule('engineer').status, 'warn', id + ' 필로티 구조기술사'); assert.equal(doc(X[id], 'piloti-struct').state, 'need'); assert.equal(doc(X[id], 'piloti-video').state, 'need'); }
assert(/간이스프링클러/.test(X.villa6.rule('smoke').value)); assert(!/간이스프링클러/.test(X.multi10.rule('smoke').value)); assert.equal(X.villa6.rule('fire-consent').value, '대상');
assert(X.villa6.rule('party-wall') && X.multi10.rule('party-wall') && !X.cafe2.rule('party-wall'));

// 6. 서류
assert.equal(doc(X.villa6, 'super-ask').state, 'need'); assert.equal(doc(X.office4, 'super-ask').state, 'no'); assert.equal(doc(X.villa6, 'joint-ledger').state, 'need'); assert.equal(doc(X.multi10, 'joint-ledger').state, 'no');
assert(/구분건물/.test(doc(X.shopvilla5, 'own-reg').title) && /8세대와 가게 2칸/.test(doc(X.shopvilla5, 'own-reg').title)); assert.equal(doc(X.multi10, 'rent-biz').state, 'maybe'); assert.equal(doc(X.cafe2, 'shop-vat').state, 'maybe'); assert.equal(doc(X.cafe2, 'move-in').state, 'no');
assert.equal(legalUse(X.villa6.p, X.villa6.d), '공동주택(다세대주택)'); assert(/10가구/.test(unitText(X.multi10.p, X.multi10.d)) && /6세대/.test(unitText(X.villa6.p, X.villa6.d)));
assert.equal(floorUse(X.shophouse4.p, X.shophouse4.d, X.shophouse4.d.floors[0]), '근린생활시설');

// 7. 땅 규모
for (const id of ids) { const { p, d } = X[id], c = capacity(p, { d }); assert(c.use && c.use.floors <= c.top && c.use.gross <= c.gross + .1, id); const k = pick(c, c.floors, Infinity); assert(Number.isInteger(k.cars) && k.cars >= 0, id); permitPath(p, { areas: { gross: k.gross, floors: k.n } }); }

// 8. 단독주택에는 새 것이 섞이지 않는다
{ const p = defaultProject(), x = look(p); assert(!x.rules.some(r => /^use-|^party-wall|^fire-consent/.test(r.id))); assert(!doc(x, 'super-ask') && !doc(x, 'joint-ledger')); assert.equal(x.pp.designated, undefined); assert.deepEqual(kindQuestions(p, x.d, x.pp), []); assert.equal(capacity(p, { d: x.d }).use, null); }

// 9. 법 조문과 질문
assert.equal(new Set(LAWS.map(l => l.id)).size, LAWS.length); for (const f of FAQ) for (const l of f.laws) assert(LAWS.some(q => q.id === l), `${f.id} ${l}`);
for (const x of Object.values(X)) for (const [k, f] of Object.entries(MINE)) { const m = f(x.p, x.d); if (m) assert(m.status && m.text && !/undefined|NaN/.test(m.text) && !polite.test(m.text), k); }
console.log('건물 종류 법규·서류·팀 통과');
