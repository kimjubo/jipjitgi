// 엘리베이터: 카, 층마다 승강장 문, 레일, 피트, 지붕 위로 나온 승강로. 자리와 치수는 engine/lift.js 하나만 본다.
import { LIFT, isLift, liftShafts, carBox } from '../engine/lift.js';
import { Geo, S, ST } from './geo.js';
import { at, rbox } from './shell.js';
const K = 1 / 1000;
/** 이 벽이 승강로에 닿았나 */
export const onLift = (f, w) => w.rooms.some(id => isLift(f.rooms.find(r => r.id === id)));
/** 1층 바닥과 기초를 비우는 피트 자리 */
export const liftPits = d => liftShafts(d).filter(s => s.from === 0).map(s => s.I);

/** 승강장 문: 쇠 문틀, 좌우로 갈라지는 두 짝, 복도 쪽 부름 단추. 벽을 빼면 벽 이름을 따라 같이 내려간다 */
export function liftDoorAt(P, f, w, o, r, c, movers) {
  const m = S([ST.interior, 'steel']), g = P.g('opening', f.index, m), T = w.thick / 2, z0 = f.z0, z1 = z0 + o.h, s0 = c - o.w / 2, s1 = c + o.w / 2, room = f.rooms.find(q => isLift(q) && w.rooms.includes(q.id)), mid = w.dir === 'h' ? room.y + room.h / 2 : room.x + room.w / 2;
  const inn = Math.sign(((mid - w.at) * (w.dir === 'h' ? r.ny : r.nx)) || 1), J = Math.max(40, (o.w - LIFT.door) / 2), Q = [-T - 14, T + 14]; // inn=승강로가 있는 쪽
  rbox(g, r, s0, s0 + J, ...Q, z0, z1); rbox(g, r, s1 - J, s1, ...Q, z0, z1); rbox(g, r, s0, s1, ...Q, z1 - 70, z1); rbox(g, r, s0, s1, -T, T, z0 - 30, z0 + 4);
  const out = -inn, u = s1 + 130, pn = P.g('hung', f.index, 'dark'), lit = P.g('hung', f.index, 'lamp'); rbox(pn, r, u - 45, u + 45, out * T, out * (T + 14), z0 + 950, z0 + 1200); for (const z of [1040, 1120]) rbox(lit, r, u - 16, u + 16, out * (T + 14), out * (T + 19), z0 + z - 16, z0 + z + 16);
  const L = (o.w - 2 * J) / 2, y = inn * (T - 45), rot = Math.atan2(-r.dy, r.dx), pos = s => { const p = at(r, s, y, 0); return [p[0], (z0 + 6) * K, p[2]]; };
  for (const [i, s] of [s0 + J, s0 + J + L].entries()) { const leaf = new Geo(); leaf.box(.002, 0, -.015, L * K - .002, (o.h - 80) * K, .015); movers.push({ wall: P.key, parts: [['steel', leaf]], a0: { rot, pos: pos(s) }, a1: { rot, pos: pos(s + (i ? 1 : -1) * L * .95) }, floor: f.index, from: ST.interior, part: 'door', c: at(r, c, 0, z0), w: o.w * K, ext: false, lift: true }); }
}

export function buildLift(P, d, W) {
  const B = (g, x, y, w, h, z0, z1) => g.box(x * K, z0 * K, y * K, (x + w) * K, z1 * K, (y + h) * K), top = d.floors.length - 1;
  for (const s of liftShafts(d)) {
    const I = s.I, C = carBox(s), f0 = s.from, ns = !s.side || 'NS'.includes(s.side), t = 200;
    if (f0 === 0) { // 피트: 단면으로 잘라야 보인다. 위에서 보면 어두운 바닥
      const ps = P.solid('conc', 'foundation', 0, 0), pg = P.g('foundation', 0, S([0, 'conc'])), lo = s.pit, hi = s.z0 - 130, X = I.x - t, Y = I.y - t, w = I.w + 2 * t, h = I.h + 2 * t;
      for (const q of [[X, Y, w, h, lo - 200, lo], [X, Y, t, h, lo, hi], [I.x + I.w, Y, t, h, lo, hi], [I.x, Y, I.w, t, lo, hi], [I.x, I.y + I.h, I.w, t, lo, hi]]) { B(ps, ...q); B(pg, ...q); }
      B(P.g('foundation', 0, S([0, 'dark'])), I.x, I.y, I.w, I.h, 4, 14); }
    /* 카: 맨 아래층에 세워 둔다 */
    const z = s.z0, H = LIFT.car.h, e = 25, st = P.g('lift', f0, 'steel'), wl = P.g('lift', f0, 'white'), open = s.sides.length ? s.sides : ['S'];
    B(P.g('lift', f0, 'wood'), C.x, C.y, C.w, C.h, z - 8, z + 4); B(st, C.x, C.y, C.w, C.h, z - 110, z - 8);
    const side = { N: [C.x, C.y, C.w, e], S: [C.x, C.y + C.h - e, C.w, e], W: [C.x, C.y, e, C.h], E: [C.x + C.w - e, C.y, e, C.h] };
    for (const k of 'NSWE') if (!open.includes(k)) { B(wl, ...side[k], z, z + H); const q = side[k], hz = k === 'N' || k === 'S', v = k === 'N' || k === 'W' ? 1 : -1; B(st, hz ? q[0] + 80 : q[0] + (v > 0 ? e + 30 : -50), hz ? q[1] + (v > 0 ? e + 30 : -50) : q[1] + 80, hz ? q[2] - 160 : 20, hz ? 20 : q[3] - 160, z + 880, z + 905); } // 뒷벽·옆벽과 손잡이
    B(P.g('ceiling', f0, 'steel'), C.x, C.y, C.w, C.h, z + H, z + H + 60); P.g('ceiling', f0, 'lamp').cyl((C.x + C.w / 2) * K, (z + H - 12) * K, (C.y + C.h / 2) * K, z * K + H * K, .16, .16, 24);
    /* 레일: 기댄 벽과 같은 이름을 붙여서, 그 벽을 빼면 같이 빠진다 */
    for (const { f, r } of s.stops) for (const q of [0, 1]) { const dir = ns ? 'v' : 'h', pos = ns ? (q ? s.x + s.w : s.x) : (q ? s.y + s.h : s.y), wall = f.walls.find(w => w.dir === dir && Math.abs(w.at - pos) < 1 && w.rooms.includes(r.id)); if (!wall) continue;
      P.key = P.walls.of.get(wall); const g = P.g('trim', f.index, 'steel'), m = ns ? C.y + C.h / 2 : C.x + C.w / 2, u = ns ? (q ? I.x + I.w - 60 : I.x) : (q ? I.y + I.h - 60 : I.y); ns ? B(g, u, m - 30, 60, 60, f.z0 - (f.index ? 300 : 0), f.z1) : B(g, m - 30, u, 60, 60, f.z0 - (f.index ? 300 : 0), f.z1); }
    P.key = null;
    /* 지붕 위로 나온 승강로: 지붕 벗기기 때 지붕과 같이 사라진다 */
    if (s.out && s.to === top) { const g = P.g('roof', top, S([ST.roofframe, 'conc'], [ST.clad, 'ext'])), so = P.solid('conc', 'roof', top, ST.roofframe), lo = s.roofZ - 150, q = { x: I.x - t, y: I.y - t, w: I.w + 2 * t, h: I.h + 2 * t };
      for (const b of [[q.x, q.y, t, q.h, lo, s.top], [I.x + I.w, q.y, t, q.h, lo, s.top], [I.x, q.y, I.w, t, lo, s.top], [I.x, I.y + I.h, I.w, t, lo, s.top], [q.x, q.y, q.w, q.h, s.top, s.z1]]) { B(g, ...b); B(so, ...b); }
      B(P.g('roof', top, S([ST.clad, 'trim'])), q.x - 40, q.y - 40, q.w + 80, q.h + 80, s.z1, s.z1 + 45); }
  }
  void W;
}
