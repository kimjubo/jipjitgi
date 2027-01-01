// 집이 여럿이거나 가게가 있는 건물 안 만들기. 같은 종류 견본만 쓰고, 똑같은 기준층을 더하고 빼서 층수를 맞춘 뒤 넓이를 늘리고 줄인다. AI 없음, 순수 함수(DOM 없음).
import { derive, bboxOf, PYEONG, MAX_FLOORS } from '../core/model.js';
import { unitsOf, unitSummary } from '../core/units.js';
import { USES, useId } from '../data/uses.js';
import { doorSwing } from '../drawings/plan-parts.js';
import { checkRules, parkingLayout } from '../engine/rules.js';
import { autoPlace } from '../engine/sitegeo.js';
import { reviewPlan, links, trueFace, josa } from './advice.js';
import { clone, transformHouse, centerOnSite, findRoom } from './geom.js';
import { stretchTo, widenWindows, grossOf } from './stretch.js';
import { scorePlan } from './score.js';
import { checkWheel } from './wheel.js';
import { frameOf, alike, REACH } from './make.js';
import { toFloors, splitShop, joinShops, isPiloti } from './repeat.js';
const FACES = ['N', 'E', 'S', 'W'], KO = { S: '남', E: '동', W: '서', N: '북' }, py = a => Math.round(a / PYEONG * 10) / 10, LAW = ['inside', 'civil', 'bcr', 'far', 'north-sun', 'open-space'], un = w => josa(w.replace(/\(.*\)$/, ''), '은', '는');
const keyOf = i => i.title.replace(/[\d.,]+/g, '#'), hardOf = (p, d) => reviewPlan(p, d).items.filter(i => i.level !== 'tip').map(keyOf), tally = l => l.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
const range = l => { const a = Math.min(...l), b = Math.max(...l); return a === b ? `${a}개` : `${a}~${b}개`; };
/** 한 집 기준으로 어긋난 정도 */
const offHome = (homes, k, n) => homes.length ? homes.reduce((s, u) => s + Math.min(2, Math.abs(u[k] - n)), 0) / homes.length : 2;

/** make.js 의 makePlans 와 같은 모양 → {plans, why} */
export function makeBuildings(base, W, templates, { max = 4 } = {}) {
  const U = USES[W.use], none = (...why) => ({ plans: [], why }); if (!U) return none('모르는 건물 종류야.'); const list = templates.filter(t => useId(t) === W.use), nm = un(U.name), why = [];
  if (!list.length) return none(`${U.name} 견본이 아직 없어서 못 만들어.`);
  if (W.floors > MAX_FLOORS) return none(`이 앱은 ${MAX_FLOORS}층까지야. ${W.floors}층은 처음부터 건축사와 구조기술사가 설계해야 해.`);
  if (W.homes > U.homes[1]) return none(W.use === 'duplex' ? '땅콩집은 두 집이야. 세 집부터는 다가구주택이나 빌라로 골라.' : W.use === 'shop' ? '상가·사무실 건물에는 집이 없어. 집도 넣으려면 상가주택으로 만들어.' : `${nm} ${U.homes[1]}집까지야. 더 많은 집은 다른 종류로 해.`);
  const target = W.py > 0 ? W.py * PYEONG : 0, shopFloor = U.shops[0] ? 1 : 0;

  /* 1. 견본마다 층수와 가게 칸을 맞춘 변형 */
  const seeds = []; let capped = 0, areaCut = 0;
  for (const t of list) {
    const sys = t.house.system, n0 = t.house.floors.length, want = W.floors || 0;
    for (const n of want && !W.homes && !W.shops ? [want] : [...new Set([want || n0, 2, 3, 4, 5])].filter(n => n <= MAX_FLOORS)) { // 층수와 집 수가 같이 안 맞으면 어느 쪽을 지킬지 고르게 둘 다 보여 준다
      const fl = toFloors(t.house.floors, n); if (!fl) continue; let vs = [{ floors: fl, notes: n === n0 ? [] : [`똑같은 층을 ${Math.abs(n - n0)}개 ${n > n0 ? '더했어' : '뺐어'}`], ops: Math.abs(n - n0) }];
      const look = f => { const d = derive({ ...base, house: { ...t.house, floors: f } }), units = unitsOf(d); return { d, units, s: unitSummary(units) }; };
      for (let i = 0; i < 4 && W.shops; i++) { const v = vs.at(-1), have = look(v.floors); if (have.s.shops.length === W.shops) break; const r = have.s.shops.length < W.shops ? splitShop(v.floors, sys) : joinShops(v.floors, sys, have.units); if (!r) break; if (Math.abs(look(r.floors).s.shops.length - W.shops) >= Math.abs(have.s.shops.length - W.shops)) break; vs.push({ floors: r.floors, notes: [...v.notes, r.note], ops: v.ops + 1 }); }
      const v = vs.at(-1), { d, units, s } = look(v.floors); if (U.homeFloors && s.homeFloors > U.homeFloors) { capped = Math.max(capped, n); continue; } if (s.homes.length < U.homes[0] || s.homes.length > U.homes[1] || s.shops.length < U.shops[0]) continue;
      const size = grossOf(v.floors); if (target && (target < size * REACH[0] || target > size * REACH[1])) { areaCut++; continue; }
      const per = Math.max(0, ...d.floors.map((_, i) => s.homes.filter(u => u.floor === i).length)), gap = (W.homes ? Math.abs(s.homes.length - W.homes) * 2 : 0) + (W.per ? Math.abs(per - W.per) * 3 : 0) + (W.shops ? Math.abs(s.shops.length - W.shops) * 2 : 0) + (W.rooms ? offHome(s.homes, 'beds', W.rooms) * 2.5 : 0) + (W.baths ? offHome(s.homes, 'baths', W.baths) * 1.5 : 0) + (W.piloti && !isPiloti(d) ? 2 : 0) + (W.shape && !t.tags.includes(W.shape) ? 1 : 0) + (want ? Math.abs(n - want) * 2.5 : Math.abs(n - n0) * (W.homes || W.per || W.shops || target ? .1 : .6));
      seeds.push({ t, ...v, gap, size, far: target ? Math.abs(Math.log(target / size)) : 0, n });
    }
  }
  const sizes = list.map(t => grossOf(t.house.floors)), span = `${U.name} 견본은 ${py(Math.min(...sizes))}평${list.length > 1 ? `에서 ${py(Math.max(...sizes))}평까지` : ''}야.`;
  const up = Object.values(USES).find(u => u.common && u.homes[1] && !!u.shops[0] === !!shopFloor && (u.homeFloors || 99) > U.homeFloors); // 층을 더 올릴 수 있는 종류가 있을 때만 권한다
  const limitText = `${nm} 집으로 쓰는 층이 ${U.homeFloors}층까지야${shopFloor ? '(가게 층은 빼고)' : ''}.${up ? ` 더 올리려면 ${josa(up.name.replace(/\(.*\)/, ''), '으로', '로')} 만들어.` : ''}`;
  if (!seeds.length) return none(...(W.floors === 1 ? [`${U.name} 견본은 2층부터라 1층짜리는 못 만들어. 2층으로 해 봐.`] : capped ? [`${W.floors || capped}층은 안 돼. ${limitText}`] : areaCut ? [`${W.py}평은 만들 수 없어. ${span} 여기서 너무 멀면 방 비례가 망가져서 안 만들어. 층수를 바꾸면 될 수도 있어.`] : [`이 조건으로는 ${U.name} 견본을 고칠 수 없어. 층수나 집 수를 바꿔 봐.`]));
  seeds.sort((a, b) => a.gap - b.gap || a.far * 2 + a.ops * .15 - b.far * 2 - b.ops * .15);

  /* 2. 늘리고 검사. 견본이 원래 안고 있던 점검 항목은 봐주고, 고치면서 새로 생긴 것만 거른다 */
  const seen = new Map(), allowed = t => { if (!seen.has(t)) { const p = { ...base, house: clone(t.house) }, d = derive(p); seen.set(t, tally(hardOf(p, d))); } return seen.get(t); }, made = []; let tries = 0;
  for (const s of seeds) { if (tries > 40 || made.length >= 14) break; let n = 0; const sys = s.t.house.system;
    for (const [ax, ay] of target ? [[1, 1], [1.7, .4], [.4, 1.7], [2, 0], [0, 2]] : [[1, 1]]) { if (n >= 2) break; tries++; const r = target ? stretchTo(s.floors, target, { ax, ay, system: sys, climate: base.site.climate }) : { floors: clone(s.floors) }; if (!r) continue; if (target) widenWindows(r.floors, sys, base.site.climate);
      const p = { ...base, house: { ...clone(s.t.house), floors: r.floors } }, d = derive(p); if (d.warnings.some(w => !/대지/.test(w.msg)) || (target && Math.abs(d.areas.gross - target) > target * .08)) continue;
      const ok = allowed(s.t), k = Math.max(1, (s.floors.length - 1) / Math.max(1, s.t.house.floors.length - 1)), fresh = [...tally(hardOf(p, d))].some(([key, c]) => c > Math.ceil((ok.get(key) || 0) * k)); if (fresh) continue;
      const was = unitSummary(unitsOf(derive({ ...p, house: { ...p.house, floors: s.floors } }))), now = unitSummary(unitsOf(d)); if (was.homes.length !== now.homes.length || was.shops.length !== now.shops.length) continue; n++; made.push({ ...s, p, area: d.areas.gross }); } }
  if (!made.length) return none(target ? `${W.py}평에 이 조건을 넣으면 방이 너무 작아지거나 창·문 자리가 안 나와. 평수나 층수를 바꿔 봐.` : '이 조건으로는 방과 창·문 자리가 안 나와. 조건을 줄여 봐.', span);

  /* 3. 땅에 놓고 채점 */
  const lawOf = (p, d) => checkRules(p, d).filter(r => r.status === 'fail' && (LAW.includes(r.id) || r.id.startsWith('build-line')));
  /** 가게 문이 길을 보나. 가게가 없으면 현관이 길을 보나 */
  const toRoad = (p, d) => { const on = d.edges.filter(e => e.road).map(e => e.face), ws = d.floors[0].walls.filter(w => w.ext && w.openings.some(o => o.kind === 'door')); const sh = ws.filter(w => w.rooms.some(id => ['shop', 'office'].includes(findRoom(d.floors[0], id)?.type))); const L = sh.length ? sh : ws; return !on.length || !L.length || L.some(w => on.includes(w.face)); };
  /** 주차가 모자라면 길 반대쪽으로 0.5m씩 물려 앞마당을 넓힌다. 법에 더 걸리면 안 옮긴다 */
  function withCars(v) {
    const lack = (p, d) => { const l = parkingLayout(p, d); return Math.max(0, l.need - l.under.length - l.yard.length); }; let n = lack(v.p, v.d); const e = v.d.edges.find(x => x.road); if (!n || !e) return v; const law = lawOf(v.p, v.d).length; let best = v;
    for (let k = 1; k <= 10 && n; k++) { const q = { ...v.p, house: { ...v.p.house, pos: { ...v.p.house.pos, x: Math.round(v.p.house.pos.x - e.outward[0] * k * 500), y: Math.round(v.p.house.pos.y - e.outward[1] * k * 500) } } }, d = derive(q), m = lack(q, d); if (m < n && !d.warnings.some(w => /대지/.test(w.msg))) { const l = lawOf(q, d); if (l.length <= law) { best = { ...v, p: q, d, law: W.fit ? l : [] }; n = m; } } }
    return best;
  }
  function put(c, turns, mirror) {
    const p = { ...c.p, house: clone(c.p.house) }; for (let i = 0; i < turns; i++) transformHouse(p, 'r', doorSwing); if (mirror) transformHouse(p, 'x', doorSwing);
    const b = bboxOf(p.house.floors.flatMap(f => f.rooms)); for (const f of p.house.floors) { f.rooms.forEach(r => { r.x -= b.x; r.y -= b.y; }); f.openings.forEach(o => { o.x -= b.x; o.y -= b.y; }); } centerOnSite(p);
    let d = derive(p), law = W.fit ? lawOf(p, d) : []; if (law.length) { const at = autoPlace(p, d, { sun: true, cars: 1 }) || autoPlace(p, d); if (at) { const q = { ...p, house: { ...p.house, pos: { ...at } } }, e = derive(q), l = lawOf(q, e); if (l.length < law.length) return { p: q, d: e, law: l, road: toRoad(q, e), turns }; } } return { p, d, law, road: toRoad(p, d), turns };
  }
  const turnsFor = f => (((FACES.indexOf(f) - 2 + Math.round((base.site.north || 0) / 90)) % 4) + 4) % 4;
  function finish(c, mirror) {
    const best = (W.face ? [turnsFor(W.face)] : [0, 1, 2, 3]).map(t => put(c, t, mirror)).sort((a, b) => a.law.length - b.law.length || b.road - a.road || a.turns - b.turns)[0], { p, d, law } = withCars(best); if (d.warnings.some(w => !/대지/.test(w.msg))) return null;
    const t = c.t, units = unitsOf(d), s = unitSummary(units), frame = frameOf(p, d), score = scorePlan(p, d), miss = [], homes = s.homes, per = Math.max(0, ...d.floors.map((_, i) => homes.filter(u => u.floor === i).length));
    const car = parkingLayout(p, d), fit = car.under.length + car.yard.length; if (W.fit && fit < car.need) miss.push(`지금 땅에 주차 ${car.need}대 중 ${fit}대만 들어가`);
    if (W.floors && d.floors.length !== W.floors) miss.push(`${W.floors}층을 원했는데 ${d.floors.length}층이야`); if (W.homes && homes.length !== W.homes) miss.push(`집 ${W.homes}채를 원했는데 ${homes.length}채${homes.length < W.homes ? '로만 됐어' : '야'}`); if (W.per && per !== W.per) miss.push(`한 층에 ${W.per}집을 원했는데 ${per}집이야`);
    if (W.shops && s.shops.length !== W.shops) miss.push(`가게 ${W.shops}칸을 원했는데 ${s.shops.length}칸${s.shops.length < W.shops ? '으로만 됐어' : '이야'}`);
    for (const [k, n, ko] of [['beds', W.rooms, '방'], ['baths', W.baths, '욕실']]) if (n) { const hit = homes.filter(u => u[k] === n || (k === 'beds' && n === 1 && u[k] === 0)).length; if (!homes.length) miss.push(`집이 없어서 ${ko} ${n}개는 못 넣어`); else if (!hit) miss.push(`집마다 ${ko} ${n}개를 원했는데 ${range(homes.map(u => u[k]))}야`); else if (hit < homes.length) miss.push(`${ko}이 ${n}개인 집은 ${homes.length}채 중 ${hit}채야`); }
    if (target && Math.abs(d.areas.gross - target) > target * .03) miss.push(`${W.py}평을 원했는데 ${py(d.areas.gross)}평이 됐어`); if (W.piloti && !isPiloti(d)) miss.push('1층이 필로티가 아니야'); if (U.homeArea && s.homeArea > U.homeArea) miss.push(`집 넓이를 다 더하면 ${Math.round(s.homeArea)}㎡라 ${nm} 안 돼. ${U.homeArea}㎡까지야`);
    const R = d.floors.flatMap(f => f.rooms); if (W.dress && !d.floors.some(f => { const g = links(f); return f.rooms.some(r => r.type === 'dress' && g.get(r.id).some(l => ['master', 'bath'].includes(findRoom(f, l.to)?.type))); })) miss.push(R.some(r => r.type === 'dress') ? '드레스룸이 안방과 바로 이어지지 않아' : '안방 드레스룸이 없어'); if (W.study && !R.some(r => r.type === 'study')) miss.push('서재가 없어');
    if (W.kind) miss.push('농막이나 쉼터는 이런 건물로 못 지어'); if (W.face && homes.length) { const sun = homes.filter(u => u.floors.some(i => d.floors[i].walls.some(w => w.ext && trueFace(w.face, p.site.north) === W.face && w.openings.some(o => o.kind === 'window') && w.rooms.some(id => u.rooms.some(r => r.id === id && r.type === 'living'))))).length; if (!sun) miss.push(`거실에 ${KO[W.face]}쪽 창이 없어`); else if (sun < homes.length) miss.push(`거실이 ${KO[W.face]}향인 집은 ${homes.length}채 중 ${sun}채야`); }
    if (W.shape && !t.tags.includes(W.shape)) miss.push(`${W.shape} 모양이 아니야`); if (W.easy) { const w = checkWheel(p, d).filter(r => ['door', 'hall', 'turn'].includes(r.id) && r.status !== 'ok'); if (w.length) miss.push(`휠체어 점검에서 걸려: ${w.map(r => r.title).join(', ')}`); }
    const asked = miss.length; miss.push(...law.map(r => `지금 땅에서 걸려: ${r.title} ${r.value}`), ...frame.bad.map(x => `뼈대 어림 판정에서 걸려: ${x}`));
    const k = target ? c.area / c.size : 1, bw = bboxOf(R), changes = [`'${t.name}' 견본에서 시작`, ...c.notes, Math.abs(k - 1) > .02 && `넓이를 ${Math.round(Math.abs(k - 1) * 100)}% ${k > 1 ? '늘렸어' : '줄였어'}`, mirror && '좌우를 뒤집었어', best.turns && !W.face && `땅에 맞춰 ${best.turns * 90}도 돌렸어`, base.house.system !== p.house.system && `뼈대와 마감은 견본 것을 써(${p.house.system})`, frame.shear && '바깥벽만으로는 바람·지진을 못 버텨서 안벽도 버티게 해야 해'].filter(Boolean);
    return { house: p.house, project: p, d, units, score, shear: frame.shear, from: t, changes, miss, area: d.areas.gross, size: [bw.w, bw.h], mirror, c, asked, n: d.floors.length, rank: asked * 40 + law.length * 10 + frame.bad.length * 4 + c.gap * 12 - score.total + c.far * 60 + c.ops * 4 };
  }
  const done = made.map(c => finish(c, false)).filter(Boolean).sort((a, b) => a.rank - b.rank); if (done.length) { const g = Math.min(...done.map(v => v.c.gap)); for (let i = done.length - 1; i > 0; i--) if (done[i].c.gap > g + 4) done.splice(i, 1); } // 말한 것과 너무 먼 안은 안 보여 준다
  if (!done.length) return none('땅에 놓아 보니 방이 겹쳐. 조건을 줄여 봐.');
  const plans = [], least = Math.min(...done.map(v => v.asked)), pick = (more, ok) => { for (const v of done) { if (plans.length >= max) return; if (v.asked <= least + more && plans.every(q => !same(q, v) && ok(q, v))) plans.push(v); } }, other = (q, v) => q.from !== v.from;
  pick(0, other); pick(0, (q, v) => other(q, v) || q.n !== v.n); pick(1, (q, v) => other(q, v) || q.n !== v.n); pick(0, () => true); pick(2, other); // 말한 조건을 못 맞춘 개수가 먼저, 땅·뼈대에 걸리는 건 그다음
  for (const v of [...plans]) { if (plans.length >= max) break; const m = finish(v.c, true); if (m && m.asked <= v.asked && plans.every(q => !same(q, m))) plans.push(m); }
  plans.sort((a, b) => a.asked - b.asked || a.rank - b.rank); plans.forEach(v => { delete v.c; delete v.rank; delete v.asked; delete v.n; });
  if (capped && !W.floors && W.homes && plans.every(v => unitSummary(v.units).homes.length < W.homes)) why.push(limitText); if (plans.length < max) why.push(`서로 다른 안이 ${plans.length}개만 나왔어. 조건을 줄이면 더 나와.`);
  return { plans, why };
}
const same = (a, b) => a.d.floors.length === b.d.floors.length && alike(a, b);
