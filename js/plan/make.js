// 조건으로 평면 만들기. 견본을 고치고(방 용도 바꾸기·덧붙이기) 늘리고 뒤집어 서로 다른 안을 만든다. AI 없음, 순수 함수(DOM 없음).
import { derive, defaultProject, wallsOf, wallThickness, PYEONG, bboxOf, MAX_FLOORS } from '../core/model.js';
import { raisePlans } from './upstairs.js';
import { innerRect, doorSwing } from '../drawings/plan-parts.js';
import { checkRules } from '../engine/rules.js';
import { checkStructure } from '../engine/structure.js';
import { reviewPlan, links, trueFace, josa } from './advice.js';
import { clone, overlap, sideOf, autoDoor, autoWindow, findRoom, transformHouse, centerOnSite, makeOpening, OPENINGS } from './geom.js';
import { stretchTo, widenWindows, grossOf } from './stretch.js';
import { scorePlan, roomCount } from './score.js';
import { checkWheel } from './wheel.js';
import { WISH } from './wish.js';
import { isComplex } from '../data/uses.js';
import { makeBuildings } from './make-building.js';
/** 견본 넓이의 몇 배까지 늘리고 줄이나. 이보다 멀면 만들지 않고 말한다 */
export const REACH = [.78, 1.28];
const eul = w => josa(w, '을', '를'), ro = w => /[ㄹ]$/.test(w.normalize('NFD').replace(/\u11af$/, 'ㄹ')) ? w + '로' : josa(w, '으로', '로');
const SLEEP = ['bed', 'master'], ROOMS = ['bed', 'master', 'study'], py = a => Math.round(a / PYEONG * 10) / 10, FACES = ['N', 'E', 'S', 'W'], KO = { S: '남', E: '동', W: '서', N: '북' }, sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
const withWalls = (f, sys) => { const d = derive({ ...defaultProject(), house: { ...defaultProject().house, system: sys, floors: [f] } }); return d.floors[0]; };
let seq = 0; const nid = p => p + 'g' + (++seq).toString(36);

/* ---------- 방 용도 바꾸기·덧붙이기. 전부 {floors, note} 목록을 돌려준다(원본은 안 건드림) ---------- */
const cleared = (r, f) => { const I = innerRect(r, f); return { short: Math.min(I.w, I.h), area: I.w * I.h / 1e6 }; };
const nameFor = (floors, base) => { const has = new Set(floors.flatMap(f => f.rooms.map(r => r.name))); if (!has.has(base)) return base; let n = 2; while (has.has(`${base} ${n}`)) n++; return `${base} ${n}`; };
function retype(floors, fi, id, type, base, sys, note, more) {
  const out = clone(floors), f = out[fi], r = findRoom(f, id), was = r.name; r.type = type; r.name = '\0'; r.name = nameFor(out, base);
  if (type === 'study' && !f.openings.some(o => o.kind === 'window' && sideOf(r, o))) { const w = autoWindow(f, id, sys, r.w * r.h / 1e6 * .13); if (!w) return null; f.openings.push(w); }
  if (more?.(f, r) === false) return null; return { floors: out, note: note(was, r.name) };
}
const eachRoom = (floors, sys, fn) => floors.flatMap((f, fi) => { const F = withWalls(f, sys), g = links(F); return F.rooms.map(r => fn(r, F, fi, g)).filter(Boolean); });
const doorTo = sys => (f, r) => { const m = f.rooms.find(q => q.type === 'master'); if (!m) return false; const w = wallsOf(f, sys).find(w => w.rooms.includes(r.id) && w.rooms.includes(m.id) && w.len >= 1200); if (!w) return false; if (f.openings.some(o => o.dir === w.dir && o.kind !== 'window' && sideOf(r, o) && sideOf(m, o))) return true;
  for (const s of [.5, .3, .7]) { const c = w.a + w.len * s; if (c - 400 > w.a + 150 && c + 400 < w.b - 150) { f.openings.push(makeOpening({ ...OPENINGS[2], w: 800 }, w, c)); return true; } } return false; };
/** 바깥벽에 새 방을 붙인다. host=붙을 방 종류. 가려지는 작은 창은 없앤다(채광은 뒤에서 다시 검사) */
function attach(floors, type, base, host, sizes, sys, say) {
  if (floors.length > 1) return []; const f = floors[0], walls = wallsOf(f, sys), bb = bboxOf(f.rooms), res = [];
  for (const w of walls.filter(w => w.ext && host.includes(findRoom(f, w.rooms.find(Boolean)).type))) for (const [a, b] of sizes) for (const [W, H] of a === b ? [[a, b]] : [[a, b], [b, a]]) {
    const h = w.dir === 'h', L = h ? W : H, D = h ? H : W; const starts = new Set([w.a, w.b - L, ...f.rooms.flatMap(r => h ? [r.x, r.x + r.w - L] : [r.y, r.y + r.h - L])]);
    for (const s of starts) { const q = { x: h ? s : w.face === 'W' ? w.at - D : w.at, y: h ? (w.face === 'N' ? w.at - D : w.at) : s, w: W, h: H }; if (Math.min(s + L, w.b) - Math.max(s, w.a) < 1300 || f.rooms.some(r => overlap(r, q))) continue;
      const n = bboxOf([bb, q]), shut = f.openings.some(o => covers(q, o) && (o.kind === 'door' || o.w > 1000)); if (shut) continue; // 현관문이나 큰 창 앞은 막지 않는다
       res.push({ q, grow: n.w * n.h - bb.w * bb.h, lost: f.openings.filter(o => o.kind === 'window' && covers(q, o)).length, host: w.rooms.find(Boolean) }); } }
  return res.sort((a, b) => a.grow + a.lost * 4e6 - b.grow - b.lost * 4e6).filter((v, i, A) => A.findIndex(u => u.q.x === v.q.x && u.q.y === v.q.y) === i).slice(0, 5).map(v => {
    const out = clone(floors), F = out[0], id = nid('r'), r = { id, name: nameFor(out, base), type, ...v.q }; F.openings = F.openings.filter(o => !(o.kind === 'window' && covers(v.q, o))); F.rooms.push(r);
    const wl = wallsOf(F, sys).find(w => w.rooms.includes(id) && w.rooms.includes(v.host)), dw = ['bath', 'dress'].includes(type) ? 800 : 900; if (!wl || wl.len < dw + 300) return null; F.openings.push(makeOpening({ ...OPENINGS[dw === 800 ? 2 : 1], w: dw }, wl, (wl.a + wl.b) / 2));
    const win = autoWindow(F, id, sys, ROOMS.includes(type) ? r.w * r.h / 1e6 * .13 : undefined); if (win) F.openings.push(win); else if (ROOMS.includes(type)) return null; return { floors: out, note: say(r.name) }; }).filter(Boolean);
}
const covers = (q, o) => { const h = o.dir === 'h', c = h ? o.x : o.y, l = h ? o.y : o.x, e = h ? [q.y, q.y + q.h] : [q.x, q.x + q.w]; return e.some(v => Math.abs(v - l) < 60) && c + o.w / 2 > (h ? q.x : q.y) && c - o.w / 2 < (h ? q.x + q.w : q.y + q.h); };
export const OPS = {
  roomDown: (fl, sys, W) => eachRoom(fl, sys, (r, F, fi) => ['study', 'bed'].includes(r.type) && !(W.study && r.type === 'study') && retype(fl, fi, r.id, 'etc', '다목적실', sys, was => `${was} 자리를 다목적실로 남겼어(방 수에서 뺐어)`)),
  roomToDress: (fl, sys, W) => eachRoom(fl, sys, (r, F, fi) => ['study', 'bed'].includes(r.type) && !(W.study && r.type === 'study') && retype(fl, fi, r.id, 'dress', '드레스룸', sys, was => `${eul(was)} 안방 드레스룸으로 바꿨어`, doorTo(sys))),
  roomUp: (fl, sys) => [...eachRoom(fl, sys, (r, F, fi) => { const c = cleared(r, F); return ['storage', 'dress', 'etc'].includes(r.type) && c.short >= 2300 && c.area >= 6.5 && retype(fl, fi, r.id, 'study', '서재', sys, was => `${eul(was)} 서재로 바꿨어`); }), ...attach(fl, 'bed', '침실', ['hall', 'living'], [[3000, 3600], [3300, 3300]], sys, n => `${eul(n)} 옆에 새로 붙였어`)],
  bathUp: (fl, sys, W) => [...eachRoom(fl, sys, (r, F, fi) => { const c = cleared(r, F); return (['storage', 'etc'].includes(r.type) || (r.type === 'dress' && !W.dress)) && c.short >= 1300 && c.area >= 2.4 && retype(fl, fi, r.id, 'bath', '욕실', sys, was => `${eul(was)} 욕실로 바꿨어`); }), ...attach(fl, 'bath', '욕실', ['hall', 'master'], [[1800, 2700]], sys, n => `${eul(n)} 옆에 새로 붙였어`)],
  bathDown: (fl, sys) => eachRoom(fl, sys, (r, F, fi, g) => { if (r.type !== 'bath') return null; const own = g.get(r.id).every(l => ['dress', ...SLEEP].includes(findRoom(F, l.to)?.type)); return retype(fl, fi, r.id, own ? 'dress' : 'storage', own ? '드레스룸' : '창고', sys, (was, now) => `${was} 자리를 ${ro(now)} 바꿨어`); }),
  dress: (fl, sys) => [...eachRoom(fl, sys, (r, F, fi) => r.type === 'storage' && retype(fl, fi, r.id, 'dress', '드레스룸', sys, was => `${eul(was)} 드레스룸으로 바꿨어`, doorTo(sys))), ...attach(fl, 'dress', '드레스룸', ['master'], [[1800, 2700]], sys, () => '드레스룸을 안방 옆에 새로 붙였어')],
  study: (fl, sys) => eachRoom(fl, sys, (r, F, fi) => r.type === 'bed' && retype(fl, fi, r.id, 'study', '서재', sys, was => `${eul(was)} 서재로 바꿨어`))
};
const count = floors => { const r = floors.flatMap(f => f.rooms), c = (...t) => r.filter(q => t.includes(q.type)).length; return { rooms: c(...ROOMS), baths: c('bath'), dress: c('dress'), study: c('study') }; };

/** 뼈대(구조 어림)가 실패 없이 서나. 안벽 합판까지 켜야 서면 shear:true */
export function frameOf(p, d) { for (const on of [false, true]) { const q = { ...p, ext: { ...p.ext, engineering: { ...(p.ext?.engineering || {}), st: { ...(p.ext?.engineering?.st || {}), innerShear: on } } } }, bad = checkStructure(q, d).filter(r => r.status === 'fail'); if (!bad.length) return { shear: on, bad: [] }; if (on) return { shear: on, bad: [...new Set(bad.map(r => r.title))] }; } }

/** 바뀐 층들을 지금 집에 얹어 검사. 못 쓰면 null */
function judge(base, floors, t) {
  const p = { ...base, house: { ...base.house, roof: { ...t.house.roof }, floors: clone(floors) } }, sys = p.house.system; widenWindows(p.house.floors, sys, p.site.climate); let d = derive(p); if (d.warnings.some(w => !/대지/.test(w.msg)) || d.floors.some(f => f.loops.length !== 1)) return null;
  const hard = reviewPlan(p, d).items.filter(i => i.level !== 'tip'); if (hard.length) return null; return { p, d, area: d.areas.gross, weak: frameOf(p, d).bad.length };
}
/** 돌리기(거실 방향)·뒤집기를 하고 땅에 놓는다 */
function place(c, base, W, mirror) {
  const p = c.p, turns = (((FACES.indexOf(W.face || 'S') - 2 + Math.round((base.site.north || 0) / 90)) % 4) + 4) % 4;
  for (let i = 0; i < turns; i++) transformHouse(p, 'r', doorSwing); if (mirror) transformHouse(p, 'x', doorSwing);
  const all = p.house.floors.flatMap(f => f.rooms), b = bboxOf(all); for (const f of p.house.floors) { f.rooms.forEach(r => { r.x -= b.x; r.y -= b.y; }); f.openings.forEach(o => { o.x -= b.x; o.y -= b.y; }); } centerOnSite(p); return p;
}
/** 조건 중 못 맞춘 것 → 글 목록 */
function misses(W, d, target, law, frame) {
  const n = roomCount(d), out = [], a = d.areas.gross; if (W.rooms && n.rooms !== W.rooms) out.push(`방 ${W.rooms}개를 원했는데 ${n.rooms}개${n.rooms < W.rooms ? '로만 됐어' : '야'}`); if (W.baths && n.baths !== W.baths) out.push(`욕실 ${W.baths}개를 원했는데 ${n.baths}개${n.baths < W.baths ? '로만 됐어' : '야'}`);
  if (target && Math.abs(a - target) > target * .03) out.push(`${W.py}평을 원했는데 ${py(a)}평이 됐어`); if (W.floors && d.floors.length !== W.floors) out.push(`${W.floors}층을 원했는데 ${d.floors.length}층이야`);
  if (W.dress && !d.floors.some(f => { const g = links(f); return f.rooms.some(r => r.type === 'dress' && g.get(r.id).some(l => findRoom(f, l.to)?.type === 'master' || (findRoom(f, l.to)?.type === 'bath'))); })) out.push(n.dress ? '드레스룸이 안방과 바로 이어지지 않아' : '안방 드레스룸이 없어'); if (W.study && !n.study) out.push('서재가 없어');
  return [...out, ...law, ...frame.bad.map(t => `뼈대 어림 판정에서 걸려: ${t}`)];
}

/**
 * 안 만들기. base=지금 프로젝트(땅·구조·마감은 그대로 쓴다), wish=WISH 형태, templates=견본 목록
 * → {plans:[{house, d, project, score, shear, from, changes:[글], miss:[글], area}], why:[글]} 안은 많아야 4개
 */
export function makePlans(base, wish, templates, opt = {}) {
  if (wish?.use && wish.use !== 'house') return makeBuildings(base, { ...WISH, ...wish }, templates, opt); // 집이 여럿이거나 가게가 있는 건물은 따로 만든다
  templates = templates.filter(t => !isComplex(t)); if (isComplex(base)) base = { ...base, house: { ...clone(defaultProject().house), pos: base.house.pos } }; // 건물에서 단독으로 돌아갈 때는 뼈대와 마감도 집 것으로
  const r = plansFor(base, wish, templates, opt), py0 = +wish?.py || 0; if (r.plans.length || wish?.floors !== 2 || wish.kind || !py0 || py0 >= TWO_MIN) return r;
  // 2층 바닥 크기보다 작게 달라고 하면 빈손으로 돌려보내지 않고 가장 작은 2층집을 보여 준다
  const s = plansFor(base, { ...wish, py: TWO_MIN }, templates, opt); s.plans.forEach(v => { v.miss = [`${py0}평을 원했는데 ${py(v.area)}평이 됐어`, ...v.miss.filter(m => !/평을 원했는데/.test(m))]; });
  return s.plans.length ? { plans: s.plans, why: [`2층집은 계단이 층마다 2평 넘게 차지해서 ${TWO_MIN}평 아래로는 방이 제대로 안 나와. 가장 작은 2층집을 보여 줄게. 더 작게 지으려면 1층으로 해.`] } : r;
}
/** 앱 점검(안방 3m, 주방 한 줄)을 지키는 가장 작은 2층집 평수 */
const TWO_MIN = 19;
function plansFor(base, wish, templates, { max = 4 } = {}) {
  const W = { ...WISH, ...wish }; if (W.kind) base = { ...base, house: { ...base.house, finishes: { ...base.house.finishes, heating: '전기 필름난방' } } }; // 농막·쉼터는 보일러 놓을 방이 없다
  const sys = base.house.system, climate = base.site.climate, target = W.py > 0 ? W.py * PYEONG : 0, why = [];
  const kindOf = t => ['farmhut', 'shelter'].includes(t.rule) ? t.rule : '', pool = templates.filter(t => kindOf(t) === (W.kind || '')), fl = t => t.house.floors.length, cap = { farmhut: 20, shelter: 33 }[W.kind];
  if (cap && target > cap * 1.01) return { plans: [], why: [`${W.kind === 'farmhut' ? '농막' : '쉼터'}은 ${cap}㎡(${py(cap)}평)까지야. 평수를 줄이거나 보통 집으로 만들어.`.replace('쉼터은', '쉼터는')] };
  if (W.floors > 2) return tall(base, W, templates, max);
  let list = pool.filter(t => !W.floors || fl(t) === W.floors); const sizes = list.map(t => grossOf(t.house.floors)), span = sizes.length ? [Math.min(...sizes), Math.max(...sizes)] : [0, 0];
  if (!list.length) return { plans: [], why: ['이 조건으로 시작할 견본이 없어. 층수를 바꿔 봐.'] };
  const far = `${W.floors ? W.floors + '층 ' : ''}견본은 ${py(span[0])}평${span[1] > span[0] + 1 ? `에서 ${py(span[1])}평까지` : ' 하나'}야. 여기서 너무 멀면 방 비례가 망가져서 안 만들어.`;
  if (target && (target < span[0] * REACH[0] || target > span[1] * REACH[1])) return { plans: [], why: [`${W.py}평은 만들 수 없어. ${far}`, ...(W.floors && pool.some(t => fl(t) !== W.floors && inReach(target, grossOf(t.house.floors))) ? [`${W.floors === 1 ? 2 : 1}층이면 만들 수 있어.`] : [])] };

  /* 1. 견본마다 방 수를 맞추는 변형들 */
  const seeds = []; for (const t of list) {
    const size0 = grossOf(t.house.floors); if (target && !inReach(target, size0, .62, 1.5)) continue; let beam = [{ floors: t.house.floors, notes: [], ops: 0 }];
    const grow = (fn, need) => { const next = beam.flatMap(b => !need(count(b.floors)) ? [b] : [b, ...fn(b.floors, sys, W).map(v => ({ floors: v.floors, notes: [...b.notes, v.note], ops: b.ops + 1 }))]); beam = next.sort((a, b) => gap(a) - gap(b) || a.ops - b.ops).slice(0, 14); };
    const gap = b => { const c = count(b.floors); return (W.rooms ? Math.abs(c.rooms - W.rooms) * 3 : 0) + (W.baths ? Math.abs(c.baths - W.baths) * 2 : 0) + (W.dress && !c.dress ? 1.5 : 0) + (W.study && !c.study ? 1.5 : 0); };
    if (W.dress) grow((f, s, w) => [...(W.rooms && count(f).rooms > W.rooms ? OPS.roomToDress(f, s, w) : []), ...OPS.dress(f, s)], c => !c.dress);
    if (W.study) grow(OPS.study, c => !c.study && (!W.rooms || c.rooms >= W.rooms - 1));
    for (let i = 0; i < 2 && W.rooms; i++) { grow(OPS.roomDown, c => c.rooms > W.rooms); grow(OPS.roomUp, c => c.rooms < W.rooms); }
    for (let i = 0; i < 2 && W.baths; i++) { grow(OPS.bathDown, c => c.baths > W.baths); grow(OPS.bathUp, c => c.baths < W.baths); }
    beam.sort((a, b) => gap(a) - gap(b) || a.ops - b.ops); let taken = 0;
    for (const b of beam) { const size = grossOf(b.floors); if (target && !inReach(target, size)) continue; if (taken >= 7) break; taken++; seeds.push({ t, ...b, gap: gap(b), size, far: target ? Math.abs(Math.log(target / size)) : 0, shape: W.shape && !t.tags.includes(W.shape) ? 1 : 0, easy: W.easy && t.rule !== 'barrierfree' ? 1 : 0 }); }
  }
  if (!seeds.length) return { plans: [], why: [`${W.py}평에 이 조건은 만들 수 없어. ${far}`] };
  seeds.sort((a, b) => a.gap - b.gap || a.shape - b.shape || a.easy - b.easy || a.far * 2 + a.ops * .15 - b.far * 2 - b.ops * .15);

  /* 2. 늘리고 검사. 견본마다 두 가지 비율까지 */
  const made = [], ratio = [[1, 1], [1.7, .4], [.4, 1.7], [1.4, .8], [.8, 1.4], [2, 0], [0, 2]], got = new Map(); let tries = 0;
  for (const s of seeds) { const key = s.t.id, mine = got.get(key) || []; if (mine.filter(v => !v.weak).length >= 3 || tries > 260) continue; let n = 0;
    for (const [ax, ay] of target ? ratio : [[1, 1]]) { if (n >= 2) break; tries++; const r = target ? stretchTo(s.floors, Math.min(target, cap || 1e9), { ax, ay, system: sys, climate }) : sys === '목구조' ? { floors: clone(s.floors) } : stretchTo(s.floors, s.size, { system: sys, climate }); if (!r) continue; const c = judge(base, r.floors, s.t); if (!c || (cap && c.area > cap)) continue; if (target && Math.abs(c.area - target) > target * .08) continue; if (!c.weak) n++; const v = { ...s, ...c, ax, ay }; made.push(v); mine.push(v); }
    got.set(key, mine); }
  if (!made.length) return { plans: [], why: [target ? `${W.py}평에 이 조건을 넣으면 방이 너무 작아지거나 창·문 자리가 안 나와. 평수를 키우거나 방 수를 줄여 봐.` : '이 조건으로는 방과 창·문 자리가 안 나와. 방 수를 줄여 봐.', far] };

  /* 3. 땅에 놓고 마무리 채점 */
  const lawIds = ['inside', 'civil', 'bcr', 'far', 'north-sun', 'open-space'], done = made.map(c => finish(c, false)).filter(Boolean);
  function finish(c, mirror) {
    const t = c.t, src = { ...c, p: { ...base, house: { ...clone(base.house), roof: { ...clone(t.house.roof) }, floors: clone(c.p.house.floors) } } }, p = place(src, base, W, mirror), d = derive(p); if (d.warnings.some(w => !/대지/.test(w.msg))) return null; if (reviewPlan(p, d).items.some(i => i.level !== 'tip')) return null;
    const law = W.fit ? checkRules(p, d).filter(r => r.status === 'fail' && (lawIds.includes(r.id) || r.id.startsWith('build-line'))).map(r => `지금 땅에서 걸려: ${r.title} ${r.value}`) : [], frame = frameOf(p, d), score = scorePlan(p, d), miss = misses(W, d, target, law, frame), faceBad = !d.floors.some(f => f.walls.some(w => w.ext && trueFace(w.face, p.site.north) === (W.face || 'S') && w.openings.some(o => o.kind === 'window') && w.rooms.some(id => findRoom(f, id)?.type === 'living')));
    if (W.face && faceBad) miss.push(`거실에 ${KO[W.face]}쪽 창이 없어`); if (W.shape && !t.tags.includes(W.shape)) miss.push(`${W.shape} 모양이 아니야`); if (W.easy) { const w = checkWheel(p, d).filter(r => ['door', 'hall', 'turn'].includes(r.id) && r.status !== 'ok'); if (w.length) miss.push(`휠체어 점검에서 걸려: ${w.map(r => r.title).join(', ')}`); }
    const k = target ? c.area / c.size : 1, bw = bboxOf(p.house.floors.flatMap(f => f.rooms)), changes = [`'${t.name}' 견본에서 시작`, ...c.notes, Math.abs(k - 1) > .02 && `넓이를 ${Math.round(Math.abs(k - 1) * 100)}% ${k > 1 ? '늘렸어' : '줄였어'}`, mirror && '좌우를 뒤집었어', W.kind && '보일러 놓을 방이 없어서 난방을 전기 필름으로 바꿨어', frame.shear && '바깥벽만으로는 바람·지진을 못 버텨서 안벽에도 구조용 합판을 대야 해'].filter(Boolean);
    return { house: p.house, project: p, d, score, shear: frame.shear, from: t, changes, miss, area: d.areas.gross, size: [bw.w, bw.h], mirror, c, rank: miss.length * 40 + (law.length ? 30 : 0) - score.total + c.far * 60 + c.ops * 4 };
  }
  done.sort((a, b) => a.rank - b.rank);
  /* 4. 서로 다른 안 고르기: 견본이 다른 것 → 바꾼 방이 다른 것 → 조건 하나를 놓친 다른 견본 → 비율이 다른 것 → 좌우 뒤집은 것 */
  const plans = [], least = done.length ? Math.min(...done.map(v => v.miss.length)) : 0, pick = (more, ok) => { for (const v of done) { if (plans.length >= max) return; if (v.miss.length <= least + more && plans.every(q => !alike(q, v) && ok(q, v))) plans.push(v); } };
  pick(0, (q, v) => q.from !== v.from); pick(0, (q, v) => q.from !== v.from || q.changes.join() !== v.changes.join()); pick(1, (q, v) => q.from !== v.from); pick(0, () => true); pick(9, (q, v) => q.from !== v.from); pick(1, () => true);
  for (const v of [...plans]) { if (plans.length >= max) break; const m = finish(v.c, true); if (m && plans.every(q => !alike(q, m))) plans.push(m); }
  plans.sort((a, b) => a.miss.length - b.miss.length || b.score.total - a.score.total); plans.forEach(v => { delete v.c; delete v.rank; });
  if (plans.length < max) why.push(`서로 다른 안이 ${plans.length}개만 나왔어. 조건을 줄이면 더 나와.`);
  return { plans, why };
}
/** 3층부터: 2층 안을 만든 다음 위층 올리기(upstairs.js)로 원하는 층까지 이어 올린다 */
function tall(base, W, templates, max) {
  const n = W.floors; if (n > MAX_FLOORS) return { plans: [], why: [`이 앱은 ${MAX_FLOORS}층까지야. ${n}층은 처음부터 건축사와 구조기술사가 설계해야 해.`] }; const ask = py => makePlans(base, { ...W, floors: 2, py, rooms: 0, baths: 0 }, templates, { max }), target = W.py > 0 ? W.py * PYEONG : 0;
  let two = ask(W.py > 0 ? W.py * 2 / n : 0); if (!two.plans.length && W.py) two = ask(0); if (!two.plans.length) return two;
  const all = two.plans.flatMap(v => raisePlans(v.project, { target: n }).plans.map(u => { const sc = scorePlan(u.project, u.d), miss = misses(W, u.d, target, W.fit ? u.law.map(r => `지금 땅에서 걸려: ${r.title} ${r.value}`) : [], u), b = bboxOf(u.d.floors[0].rooms);
    return { v, house: u.project.house, project: u.project, d: u.d, score: sc, shear: u.shear || v.shear, from: v.from, changes: [...v.changes, `3층${n > 3 ? `부터 ${n}층까지` : ''}: ${u.name}`], miss, area: u.d.areas.gross, size: [b.w, b.h], rank: miss.length * 40 + (target ? Math.abs(Math.log(target / u.d.areas.gross)) * 60 : 0) - sc.total }; })).sort((a, b) => a.rank - b.rank);
  const plans = []; for (const pass of [0, 1]) for (const c of all) if (plans.length < max && !plans.includes(c) && (pass || plans.every(q => q.v !== c.v))) plans.push(c); plans.forEach(c => { delete c.v; delete c.rank; });
  return { plans, why: [`${n}층 견본은 없어서 2층 견본 위에 같은 계단 자리로 이어 올렸어.`, ...(plans.length ? [] : ['그런데 위층 방이 안 들어가. 층수를 줄여 봐.'])] };
}
/** 눈으로 봐서 같은 안인가: 방 구성이 같고 벽 줄이 모두 60cm 안에서만 다름 */
export function alike(a, b) { const key = v => v.d.floors.map(f => f.rooms.map(r => r.type).sort().join()).join('/'); if (key(a) !== key(b)) return false;
  return a.d.floors.every((f, i) => f.rooms.every(r => b.d.floors[i].rooms.some(q => q.type === r.type && ['x', 'y', 'w', 'h'].every(k => Math.abs(q[k] - r[k]) <= 600)))); }
const inReach = (target, size, lo = REACH[0], hi = REACH[1]) => target >= size * lo && target <= size * hi;
