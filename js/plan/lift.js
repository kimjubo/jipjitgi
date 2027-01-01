// 엘리베이터 자동 자리: 전 층 같은 자리에 승강로를 놓고 문을 단다. 순수 함수(DOM 없음). 받은 project 는 고치지 않고 새 floors 를 돌려준다.
import { derive, wallsOf, uid, bboxOf } from '../core/model.js';
import { unitsOf } from '../core/units.js';
import { isComplex } from '../data/uses.js';
import { LIFT, isLift, liftShafts, liftOf } from '../engine/lift.js';
import { lightGroups, checkRules } from '../engine/rules.js';
import { reviewPlan, trueFace } from './advice.js';
import { clone, overlap, slotOn, makeOpening, autoDoor, autoWindow, findRoom, newName, sideOf, OPENINGS } from './geom.js';
const PASS = { core: -2, hall: 0, living: 1, entry: 2.5, kitchen: 6 }, coreOf = f => f.rooms.some(r => r.type === 'core'), passOf = (f, r) => coreOf(f) && r?.type !== 'core' ? undefined : PASS[r?.type], OPP = { N: 'S', S: 'N', E: 'W', W: 'E' }, preset = k => OPENINGS.find(o => o.key === k), near = (a, b) => Math.abs(a - b) < 60;
/** 자리를 떼어 줄 수 있는 방: [감점, 남아야 하는 짧은 쪽] */
const GIVE = { core: [1, 1300], shop: [5, 2700], office: [5, 2400], storage: [1, 900], hall: [2, 1200], living: [6, 2900], etc: [4, 2400], dress: [5, 1200], study: [7, 2700], kitchen: [9, 2900], master: [9, 3300], bed: [9, 2700] };
const cOf = o => o.dir === 'h' ? o.x : o.y, lOf = o => o.dir === 'h' ? o.y : o.x, on = (o, w, c) => ({ ...o, dir: w.dir, x: w.dir === 'h' ? c : w.at, y: w.dir === 'h' ? w.at : c });
const segOf = (walls, o) => walls.find(w => w.dir === o.dir && near(w.at, lOf(o)) && cOf(o) > w.a && cOf(o) < w.b), keyOf = i => i.id.replace(/-\d+$/, '') + '|' + i.title;
const boxGap = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));

/** 방 r 에서 네모 q 와 겹치는 몫을 떼어 낸다. up=위층(가족실은 좁아도 된다) → [{남은 방, 창고로 바뀔 조각}] 후보 */
function cuts(r, q0, up) {
  const give = r.type === 'living' && up ? [5, 2100] : GIVE[r.type]; if (!give) return []; const q = { x: Math.max(q0.x, r.x), y: Math.max(q0.y, r.y) }; q.w = Math.min(q0.x + q0.w, r.x + r.w) - q.x; q.h = Math.min(q0.y + q0.h, r.y + r.h) - q.y; const out = [], R = r.x + r.w, B = r.y + r.h, qR = q.x + q.w, qB = q.y + q.h;
  if (r.w - q.w < 1 && r.h - q.h < 1) return ['storage', 'dress', 'etc'].includes(r.type) ? [{ main: null, bits: [], cost: give[0] }] : [];
  for (const v of [true, false]) { // v=세로 띠(가로로 자른다)
    const lo = v ? near(q.x, r.x) : near(q.y, r.y), hi = v ? near(qR, R) : near(qB, B); if (!lo && !hi) continue; const left = v ? r.w - q.w : r.h - q.h, main = v ? { x: lo ? qR : r.x, y: r.y, w: left, h: r.h } : { x: r.x, y: lo ? qB : r.y, w: r.w, h: left };
    const bits = (v ? [[r.y, q.y], [qB, B]] : [[r.x, q.x], [qR, R]]).filter(([a, b]) => b - a > 1).map(([a, b]) => v ? { x: q.x, y: a, w: q.w, h: b - a } : { x: a, y: q.y, w: b - a, h: q.h }); if (bits.length > 1 || bits.some(b => Math.min(b.w, b.h) < 1100)) continue;
    if (left < 1) { if (['storage', 'dress', 'etc'].includes(r.type) && bits.length === 1) out.push({ main: bits[0], bits: [], cost: give[0] + 1 }); continue; } if (Math.min(main.w, main.h) < give[1]) continue; out.push({ main, bits, cost: give[0] + bits.length * 2 });
  } return out;
}
/** 층 하나에 q 자리를 비우고 승강로 방을 놓는다(문은 나중에) → {f, id, cost, how, from} | null */
function settle(f0, q, sys, floors, cut, up) {
  const f = clone(f0), had = f.rooms.find(r => isLift(r) && near(r.x, q.x) && near(r.y, q.y) && near(r.w, q.w) && near(r.h, q.h)); if (had) return { f, id: had.id, cost: 0, how: 'kept', from: '' };
  const hits = f.rooms.filter(r => overlap(r, q)); if (hits.length > 2) return null; const id = uid('r'), lift = { id, name: '엘리베이터', type: 'lift', x: q.x, y: q.y, w: q.w, h: q.h }, W0 = wallsOf(f, sys); let cost = 0, how = 'attach', from = '';
  for (const r of hits) { const all = cuts(r, q, up), c = all[cut % all.length]; if (!c) return null; cost += c.cost; how = 'carve'; from ||= r.name; if (c.main) Object.assign(r, c.main); else f.rooms = f.rooms.filter(v => v !== r); c.bits.forEach(b => f.rooms.push({ id: uid('r'), name: newName([...floors, f], '창고'), type: 'storage', ...b })); }
  f.rooms.push(lift); const W1 = wallsOf(f, sys), keep = [], lost = [];
  for (const o of f.openings) {
    const was = segOf(W0, o), now = segOf(W1, o); if (now && !now.rooms.includes(id) && (!was || was.ext === now.ext) && cOf(o) - o.w / 2 >= now.a - 1 && cOf(o) + o.w / 2 <= now.b + 1) { keep.push(o); continue; } lost.push({ o, was });
  }
  for (const { o, was } of lost) {
    if (!was) { keep.push(o); continue; } const ids = was.rooms.filter(Boolean), line = W1.filter(w => !w.rooms.includes(id) && w.ext === was.ext && (was.ext ? w.rooms.includes(ids[0]) : ids.every(v => w.rooms.includes(v)))).sort((a, b) => near(b.at, lOf(o)) - near(a.at, lOf(o)) || b.len - a.len); let done = false;
    for (const w of line) { const width = o.kind === 'door' ? o.w : Math.min(o.w, w.len - 300); if (width < (o.kind === 'window' ? 600 : 800)) continue; const c = slotOn(w, width, near(w.at, lOf(o)) && w.dir === o.dir ? cOf(o) : (w.a + w.b) / 2, keep); if (c === null) continue; keep.push(on({ ...o, w: width }, w, c)); cost += .8; done = true; break; }
    if (!done) { if (o.style === '현관문') return null; cost += o.kind === 'window' ? 3 : 2; }
  }
  f.openings = keep; return { f, id, cost, how, from };
}
/** 문이 갈 수 있는 쪽: 쪽 → {w, rank}. 층마다 모아서 한쪽으로 맞춘다 */
function sidesOf(f, id, sys) {
  const r = findRoom(f, id), out = {}; for (const o of f.openings) { const s = sideOf(r, o); if (s && o.kind !== 'window') out[s] = { rank: 0, has: true }; }
  for (const w of wallsOf(f, sys)) { if (w.ext || !w.rooms.includes(id) || w.len < LIFT.door + 250) continue; const q = findRoom(f, w.rooms.find(v => v !== id)), rank = passOf(f, q); if (rank === undefined) continue; const s = w.dir === 'h' ? near(w.at, r.y) ? 'N' : 'S' : near(w.at, r.x) ? 'W' : 'E'; if (slotOn(w, 900, (w.a + w.b) / 2, f.openings) === null) continue; if (!out[s] || (!out[s].has && rank < out[s].rank)) out[s] = { w, rank, to: q.name }; }
  return out;
}
/** 층마다 문 쪽 고르기: 모두 같은 쪽 → 마주 보는 두 쪽(문이 앞뒤로 달린 제품) → 없음 */
function chooseSides(all) {
  let best = null; for (const s of 'NSEW') { if (all.every(a => a[s])) { const c = all.reduce((t, a) => t + a[s].rank, 0) / all.length; if (!best || c < best.cost) best = { pick: all.map(() => s), cost: c }; } }
  if (best) return best; for (const s of 'NE') { const t = OPP[s]; if (all.every(a => a[s] || a[t])) { const pick = all.map(a => a[s] && (!a[t] || a[s].rank <= a[t].rank) ? s : t), c = 7 + all.reduce((x, a, i) => x + a[pick[i]].rank, 0) / all.length; if (!best || c < best.cost) best = { pick, cost: c, two: true }; } }
  return best;
}
/** 채광이 모자라진 방에 창을 보탠다 */
function lighten(f, sys, up) {
  for (let n = 0; n < 4; n++) { const walls = wallsOf(f, sys); f.openings.forEach(o => segOf(walls, o)?.openings.push(o)); const bad = lightGroups({ rooms: f.rooms.map(r => ({ ...r, area: r.w * r.h / 1e6 })), walls }).find(g => g.glass < g.area * .1 || g.vent < g.area * .05); if (!bad) return; let ok = false;
    for (const id of bad.ids) { const o = autoWindow(f, id, sys, Math.max(bad.area * .11 - bad.glass, bad.area * .055 - bad.vent, .4)); if (o) { if (up && o.sill < 900) { o.sill = 900; o.h = Math.min(o.h, f.ceiling - 1000); } f.openings.push(o); ok = true; break; } } if (!ok) return; }
}
/** 전 층에 q 자리로 놓아 본다 → {floors, cost, how, …} | null */
function build(p, q, cut, base) {
  const sys = p.house.system, out = [], all = []; let cost = 0; const hows = [];
  for (const [i, f0] of p.house.floors.entries()) { const s = settle(f0, q, sys, p.house.floors, cut, i > 0); if (!s) return null; const sd = sidesOf(s.f, s.id, sys); if (!Object.keys(sd).length) return null; out.push(s); all.push(sd); cost += s.cost / p.house.floors.length; hows.push(s); }
  const side = chooseSides(all); if (!side) return null; cost += side.cost;
  out.forEach((s, i) => { const v = all[i][side.pick[i]]; if (!v.has) s.f.openings.push(makeOpening(preset('slide'), v.w, slotOn(v.w, 900, (v.w.a + v.w.b) / 2, s.f.openings))); });
  const floors = out.map(s => s.f); for (const f of floors) for (const r of f.rooms) { if (r.type === 'void' || f.openings.some(o => o.kind !== 'window' && sideOf(r, o))) continue; const o = autoDoor(f, r.id, sys); if (!o) return null; f.openings.push(o); if (f.rooms.some(v => isLift(v) && sideOf(v, o))) return null; } floors.forEach((f, i) => lighten(f, sys, i > 0));
  const np = { ...p, house: { ...p.house, floors } }, d = derive(np); if (d.warnings.some(w => !base.warn.has(w.msg) && !/대지/.test(w.msg)) || d.floors.some((f, i) => f.loops.length > base.loops[i])) return null;
  if (base.units && unitKey(d) !== base.units) return null; // 집 사이 경계가 무너지면 안 된다
  const shaft = liftOf(d); if (!shaft?.full || Math.min(shaft.I.w, shaft.I.h) < LIFT.inner) return null;
  const law = checkRules(np, d).filter(r => r.status === 'fail' && r.id !== 'selfbuild' && !base.law.has(r.id)); if (law.length) { base.blocked.add(law[0].title); return null; }
  const fresh = reviewPlan(np, d).items.filter(i => i.level !== 'tip' && !base.seen.has(keyOf(i))); if (fresh.length) return null;
  const first = hows.find(h => h.how === 'carve'), attach = hows[0].how === 'attach'; return { ok: true, floors, id: out[0].id, cost, side: side.pick[0], two: !!side.two, how: attach ? 'attach' : hows[0].how, from: first?.from || '', to: all[0][side.pick[0]].to || '' };
}
/** 자리 후보를 값싼 순서로 */
function spots(p, size) {
  const F = p.house.floors, north = p.site.north || 0, xs = new Set(), ys = new Set(), [w, h] = size, bb = bboxOf(F[0].rooms), out = []; for (const f of F) for (const r of f.rooms) { for (const x of [r.x, r.x + r.w, r.x - w, r.x + r.w - w]) xs.add(x); for (const y of [r.y, r.y + r.h, r.y - h, r.y + r.h - h]) ys.add(y); }
  const stairs = F[0].rooms.filter(r => r.type === 'stairs'), touch = (r, q) => boxGap(r, q) < 1 && Math.max(Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x), Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y)) >= LIFT.door + 250;
  for (const x of xs) for (const y of ys) {
    const q = { x, y, w, h }; let c = 0, ok = true, carve = 1;
    for (const [i, f] of F.entries()) { const hit = f.rooms.filter(r => overlap(r, q)), ks = hit.map(r => cuts(r, q, i > 0)); if (hit.length > 2 || ks.some(k => !k.length)) { ok = false; break; } const by = f.rooms.filter(r => !hit.includes(r) && touch(r, q) && passOf(f, r) !== undefined).map(r => passOf(f, r)); ks.forEach((k, j) => { carve = Math.max(carve, k.length); c += k[0].cost; if (passOf(f, hit[j]) !== undefined) by.push(passOf(f, hit[j])); }); if (!by.length) { ok = false; break; } c += Math.min(...by); }
    if (!ok) continue; const all = bboxOf([bb, q]), grown = (all.w * all.h - bb.w * bb.h) / 1e6, out4 = [['N', bb.y - y], ['S', y + h - bb.y - bb.h], ['W', bb.x - x], ['E', x + w - bb.x - bb.w]].filter(v => v[1] > 0);
    const cost = c / F.length + (grown > 0 ? 3 + grown * .12 : 0) + (out4.some(v => trueFace(v[0], north) === 'S') ? 5 : 0) + (stairs.length ? Math.min(...stairs.map(s => boxGap(s, q))) / 1500 : 0); for (let k = 0; k < carve; k++) out.push({ q, k, cost: cost + k * .1 });
  } return out.sort((a, b) => a.cost - b.cost);
}
/** 집·가게 묶음이 그대로인지 보는 열쇠(떼어 낸 창고·승강로는 뺀다) */
const unitKey = d => unitsOf(d).filter(u => u.kind !== 'common' && u.rooms.some(r => !['storage', 'lift'].includes(r.type))).map(u => u.name + u.beds + u.baths).join();
const baseOf = p => { const d = derive(p); return { d, units: isComplex(p) ? unitKey(d) : '', warn: new Set(d.warnings.map(w => w.msg)), loops: d.floors.map(f => f.loops.length), law: new Set(checkRules(p, d).filter(r => r.status === 'fail').map(r => r.id)), seen: new Set(reviewPlan(p, d).items.map(keyOf)), blocked: new Set() }; };

const over200 = (p, floors) => derive(p).areas.gross <= 200 && derive({ ...p, house: { ...p.house, floors } }).areas.gross > 200; // 건설산업기본법 제41조

/** 엘리베이터를 전 층에 놓는다 → {ok, floors, why, id, how:'attach'|'carve'|'kept', side}. 못 놓으면 floors 는 null 이고 why 가 까닭 */
export function addLift(project) {
  const no = why => ({ ok: false, floors: null, why }), F = project.house.floors; if (F.length < 2) return no('1층집이라 엘리베이터가 필요 없어. 2층부터 올린 다음 눌러.');
  const d = derive(project), shafts = liftShafts(d); if (shafts.some(s => s.full && s.stops.every(v => v.doors.length))) return no('엘리베이터가 이미 모든 층에 있어.');
  const clean = { ...project, house: { ...project.house, floors: F.map(f => { const g = clone(f), out = g.rooms.filter(isLift); if (!out.length) return g; g.openings = g.openings.filter(o => !out.some(r => sideOf(r, o))); g.rooms = g.rooms.filter(r => !isLift(r)); return g; }) } };
  const base = baseOf(project); let best = null;
  for (const s of shafts) for (const k of [0, 1]) { const b = build(project, { x: s.x, y: s.y, w: s.w, h: s.h }, k, base); if (b && b.floors.every(f => f.rooms.filter(isLift).length === 1) && (!best || b.cost < best.cost)) best = b; } // 이미 놓은 칸이 있으면 그 자리를 나머지 층에
  const big = Math.max(LIFT.size, Math.ceil((LIFT.inner + Math.max(...d.floors[0].walls.filter(w => w.ext).map(w => w.thick))) / 100) * 100), M = (big / 1000).toFixed(1); // 벽이 두꺼운 집(조적)은 칸도 커야 안쪽이 남는다
  if (!best) { const from = shafts.length ? clean : project, b0 = shafts.length ? baseOf(from) : base; let tried = 0;
    for (const n of [...new Set([big, LIFT.size, 1800])]) { for (const s of spots(from, [n, n])) { if (best && s.cost > best.cost + 1) break; if (++tried > 90) break; const b = build(from, s.q, s.k, b0); if (b) { b.cost = Math.max(b.cost, s.cost) + (n < LIFT.size ? 1 : 0); if (!best || b.cost < best.cost) best = b; } } if (best) break; tried = 0; }
    b0.blocked.forEach(v => base.blocked.add(v)); }
  if (!best) return no(base.blocked.size ? `바깥에 붙이면 '${[...base.blocked][0]}'에 걸리고, 집 안에는 전 층에서 같은 자리를 못 찾았어. 계단 옆 방을 ${M}m 줄여서 자리를 만든 다음 다시 눌러.` : `전 층에서 같은 자리를 못 찾았어. 계단이나 복도 옆에 ${M}m × ${M}m를 비우고 다시 눌러.`);
  const where = best.how === 'kept' ? '이미 놓은 자리에 맞춰 나머지 층에도 넣었어.' : best.how === 'attach' ? `집 바깥에 붙였어. ${best.to || '복도'} 쪽으로 타.` : `${best.from} 한쪽을 떼어 만들었어. ${best.to || '복도'} 쪽으로 타.`;
  return { ...best, why: `${where}${best.two ? ' 층마다 문 방향이 앞뒤로 달라서 문이 양쪽인 제품이 필요해.' : ''}${over200(project, best.floors) ? ' 연면적이 200㎡를 넘어서 이제 등록된 건설업체가 지어야 해.' : ''}` };
}
/** 엘리베이터를 뺀다. 바깥에 붙은 칸은 없애고, 집 안에서 떼어 낸 칸은 옆방에 돌려주거나 창고로 남긴다 → {ok, floors, why} */
export function removeLift(project) {
  const d = derive(project), sys = project.house.system, floors = clone(project.house.floors), shafts = liftShafts(d); if (!shafts.length) return { ok: false, floors: null, why: '뺄 엘리베이터가 없어.' }; let store = 0, back = 0;
  for (const s of shafts) { const outside = s.stops.every(({ f, r }) => { const e = f.walls.filter(w => w.ext && w.rooms.includes(r.id)).reduce((t, w) => t + w.len, 0); return e > (r.w + r.h) * 1.05; });
    for (const { f: df, r } of s.stops) { const f = floors[df.index], q = findRoom(f, r.id), mine = f.openings.filter(o => sideOf(q, o)), drop = () => { f.rooms = f.rooms.filter(v => v !== q); f.openings = f.openings.filter(o => !mine.includes(o)); }; if (outside) { drop(); continue; }
      const host = f.rooms.filter(v => v !== q && !['stairs', 'void', 'entry', 'bath', 'utility', 'boiler'].includes(v.type)).filter(v => (near(v.x, q.x) && near(v.w, q.w) && (near(v.y + v.h, q.y) || near(q.y + q.h, v.y))) || (near(v.y, q.y) && near(v.h, q.h) && (near(v.x + v.w, q.x) || near(q.x + q.w, v.x))))[0];
      if (host) { drop(); const b = bboxOf([host, q]); Object.assign(host, { x: b.x, y: b.y, w: b.w, h: b.h }); back++; } else { q.type = 'storage'; q.name = newName(floors, '창고'); store++; } } }
  floors.forEach((f, i) => { for (const r of f.rooms) if (r.type !== 'void' && !f.openings.some(o => o.kind !== 'window' && sideOf(r, o))) { const o = autoDoor(f, r.id, sys); if (o) f.openings.push(o); } lighten(f, sys, i > 0); });
  return { ok: true, floors, why: store ? '엘리베이터를 뺐어. 집 안에 있던 자리는 창고로 바꿨어.' : back ? '엘리베이터를 빼고 자리는 옆방에 돌려줬어.' : '엘리베이터를 뺐어.' };
}
