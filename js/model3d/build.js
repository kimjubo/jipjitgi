// 집 모델 + derive() → three 그룹. 보기 거르기(층·지붕·단계)는 filter() 한 곳에서 한다.
import * as THREE from 'three';
import { Parts, ST } from './geo.js';
import { buildShell } from './shell.js';
import { buildOpenings } from './openings.js';
import { buildRoofs } from './roof.js';
import { buildFrame } from './frame.js';
import { buildStairs, buildFurniture } from './interior.js';
import { buildContext } from './context.js';
import { buildLift } from './lift.js';
import { buildPiloti, buildSigns } from './shops.js';
import { isComplex } from '../data/uses.js';
import { wallPieces, lowered, buildCut, trim } from './cut.js';
const NOCAST = new Set(['glass', 'lamp', 'bound', 'field', 'grass', 'hill', 'hill2', 'asphalt', 'line']), CUT = new Set(['wallskin', 'wallcore', 'wallint', 'finish', 'opening', 'trim', 'frame', 'wall', 'hung']), LOWS = new Set(['curb', 'prop']), OUT = new Set(['ground', 'road', 'path', 'bound', 'trees', 'people', 'neighbors', 'hills']);

export function buildHouse(project, d, mats, { lite = false } = {}) {
  const pieces = wallPieces(d), P = new Parts(pieces), Q = new Parts(), safe = (n, f) => { try { return f(); } catch (e) { console.error('3D ' + n, e); return null; } };
  const sh = safe('벽', () => buildShell(P, project, d)) || { porches: [], holes: [] }, op = sh.W && safe('창호', () => buildOpenings(P, d, sh.W)) || { movers: [], snaps: [] };
  if (sh.W) safe('지붕', () => buildRoofs(P, project, d, sh.W)); if (!lite && sh.W) safe('뼈대', () => buildFrame(P, project, d, sh.W, sh.holes));
  if (sh.W && isComplex(project)) { safe('필로티', () => buildPiloti(P, project, d, sh.W)); safe('간판', () => buildSigns(P, project, d)); }
  if (sh.W) safe('엘리베이터', () => buildLift(P, d, sh.W)); const steps = safe('계단', () => buildStairs(P, d)) || []; safe('가구', () => buildFurniture(P, project, d)); const ctx = safe('둘레', () => buildContext(Q, project, d, sh.porches, lite)) || { center: [0, 0], radius: 15 };
  const root = new THREE.Group(), house = new THREE.Group(), around = new THREE.Group(); house.name = '집'; around.name = '둘레'; house.position.set(project.house.pos.x / 1000, 0, project.house.pos.y / 1000); root.add(house, around); root.updateMatrixWorld(true);
  const metas = [], solids = [], put = (list, g) => { for (const e of list) { if (e.geo.empty) continue; const m = new THREE.Mesh(e.geo.build()); m.name = `${e.part}${e.floor >= 0 ? e.floor + 1 : ''}`; g.add(m); metas.push({ mesh: m, geometry: m.geometry, cuts: e.geo.cuts, part: e.part, floor: e.floor, mats: e.mats }); } }, putSolids = (src, g) => { for (const e of src.solids.values()) if (!e.geo.empty) solids.push({ kind: e.kind, part: e.part, floor: e.floor, from: e.from, cuts: e.geo.cuts, geometry: e.geo.build(), parent: g }); };
  put(P.map.values(), house); put(Q.map.values(), around);
  if (!lite) { putSolids(P, house); putSolids(Q, around); }
  const movers = op.movers.map(o => { const g = new THREE.Group(); g.name = '문'; for (const [k, geo] of o.parts) if (!geo.empty) { const m = new THREE.Mesh(geo.build(), mats.get(k)); m.castShadow = k !== 'glass'; m.receiveShadow = true; g.add(m); } house.add(g); const e = { ...o, group: g, t: 0, want: 0 }; pose(e); return e; });
  const top = d.floors.length - 1;
  function show(part, floor, st) { const max = st.level ?? top, peel = !st.roof || st.level != null; if (OUT.has(part)) return part === 'neighbors' ? st.context : part === 'people' ? st.context && !st.walk : part === 'trees' || part === 'hills' ? st.context : true; if (part === 'roof' || part === 'gable') return !peel; if (part === 'furniture' || part === 'hung') return st.furniture && floor <= max; if (part === 'ceiling') return peel ? floor < max : floor <= max; return floor <= max; }
  /* 벽 빼기: 보는 층의 벽·창호·벽걸이에서 내린 벽 몫을 걷어 내고 그 자리에 턱을 세운다. 턱은 처음 켤 때 만든다 */
  const done = new Set(), sets = new Map(); let added = false;
  function cutOf(st) { if (!sh.W || st.walk || !st.walls || st.walls === 'up' || !d.floors.length) return null; const floor = Math.min(st.level ?? top, top), id = st.walls === 'down' ? `${floor}down` : `${floor}${st.side}`; if (!sets.has(id)) sets.set(id, lowered(d, pieces, floor, st.walls, st.side)); if (!done.has(floor)) { done.add(floor); const N = new Parts(pieces); safe('벽 턱', () => buildCut(N, d, sh.W, floor)); put(N.map.values(), house); putSolids(N, house); added = true; } return { floor, id, front: st.walls === 'front', low: sets.get(id) }; }
  /** 이 부위에서 남길 벽 조각. 다 남기면 null, 하나도 안 남기면 false */
  function keepOf(e, c) { if (LOWS.has(e.part)) return c?.floor === e.floor && (k => c.low.has(k)); if (e.part === 'cap') return !!c?.front && c.floor === e.floor && (k => !c.low.has(k)); return c?.floor === e.floor && CUT.has(e.part) ? k => !c.low.has(k) : null; }
  const cutBy = (e, c) => { const f = keepOf(e, c); return f === false ? false : trim(e, c?.id, f); };
  /** 새로 만든 턱이 있으면 true(단면 채움을 다시 읽어야 한다) */
  function filter(st) { const c = cutOf(st); solids.forEach(s => { s.off = !cutBy(s, c); }); for (const m of metas) { const k = m.mats[st.stage]; m.mesh.visible = !!k && show(m.part, m.floor, st) && (m.part !== 'prop' || st.furniture) && cutBy(m, c); if (k) { m.mesh.material = mats.get(k); m.mesh.castShadow = !NOCAST.has(k) && m.part !== 'frame'; m.mesh.receiveShadow = !['bound', 'lamp', 'hill', 'hill2', 'glass'].includes(k); if (st.stage < ST.interior && m.part === 'frame') m.mesh.castShadow = true; } } movers.forEach(o => { o.group.visible = st.stage >= o.from && show('door', o.floor, st) && !(c?.floor === o.floor && c.low.has(o.wall)); }); const a = added; added = false; return a; }
  const boxH = new THREE.Box3(); for (const f of d.floors) for (const r of f.rects) { boxH.expandByPoint(new THREE.Vector3(r.x / 1000, 0, r.y / 1000)); boxH.expandByPoint(new THREE.Vector3((r.x + r.w) / 1000, f.z1 / 1000, (r.y + r.h) / 1000)); } boxH.max.y = Math.max(0, boxH.max.y, d.areas.height / 1000); if (!d.footprint.length) boxH.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 3, 8)); boxH.translate(house.position);
  return { root, house, around, metas, solids, movers, snaps: op.snaps, steps, holes: sh.holes, porches: sh.porches, ctx, box: boxH, filter, show, dispose() { root.traverse(o => o.geometry?.dispose()); solids.forEach(s => s.geometry.dispose()); root.removeFromParent(); } };
}
/** 문짝 위치. t 0=닫힘 1=열림 */
export function pose(e) { const { a0, a1, t } = e, g = e.group; g.rotation.y = a0.rot + (a1.rot - a0.rot) * t; g.position.set(...a0.pos.map((v, i) => v + (a1.pos[i] - v) * t)); }
