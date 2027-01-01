// 여러 집·가게 건물에만 붙는 3D: 필로티 기둥·보·천장·바닥, 주차 선과 차, 가게 간판, 유리문. 단독주택이면 부르지 않는다.
import { unionRects } from '../core/model.js';
import { bld, signsOf, POST, BEAM } from '../drawings/units.js';
import { pilotiBeams } from '../drawings/sys/piloti.js';
import { parkingLayout } from '../engine/rules.js';
import { Geo, S, ST, grow } from './geo.js';
import { at, rbox, band, runsOf, wallMats } from './shell.js';
const K = 1 / 1000, DROP = 350; // 2층 바닥에서 필로티 천장까지. 보·천장은 2층 부위로 담아 1층만 볼 때 주차장이 보인다
const boxOf = (g, r, z0, z1) => g.box(r.x * K, z0 * K, r.y * K, (r.x + r.w) * K, z1 * K, (r.y + r.h) * K);

export function buildPiloti(P, project, d, W) {
  const B = bld(project, d), f1 = d.floors[1]; if (!B.on || !f1 || B.piloti.area < 1) return; const low = grow(d.floors[0].rects, W.t / 2), zt = f1.z0 - DROP, zb = zt - BEAM, rc = S([ST.frame, 'rebar'], [ST.roofframe, 'form'], [ST.sheath, 'conc']), M = wallMats(W);
  const beams = P.g('floor', 1, rc), sb = P.solid('conc', 'floor', 1, ST.sheath), ceil = P.g('floor', 1, S([ST.clad, 'soffit'])), warm = P.g('floor', 1, S([ST.insul, 'eps'], [ST.clad, null])), ws = P.solid('eps', 'floor', 1, ST.insul), lamp = P.g('floor', 1, S([ST.interior, 'lamp'])), slab = P.g('outside', 0, S([ST.clad, 'pilotifloor'])), posts = P.g('post', 0, rc), sp = P.solid('conc', 'post', 0, ST.sheath), guard = P.g('post', 0, S([ST.done, 'dark']));
  for (const q of pilotiBeams(B)) { const e = Math.min(200, W.t / 2 - 40), r = q.dir === 'h' ? { x: q.a - e, y: q.at - e, w: q.b - q.a + 2 * e, h: 2 * e } : { x: q.at - e, y: q.a - e, w: 2 * e, h: q.b - q.a + 2 * e }; for (const v of unionRects([r], low)) { boxOf(beams, v, zb, f1.z0 - W.slab); boxOf(sb, v, zb, f1.z0 - W.slab); } }
  const over = unionRects(grow(f1.rects, W.t / 2 - 15), low); for (const v of over) { boxOf(ceil, v, zt, zt + 20); boxOf(warm, v, zt + 20, Math.min(zt + 160, f1.z0 - W.slab)); boxOf(ws, v, zt + 20, Math.min(zt + 160, f1.z0 - W.slab)); boxOf(slab, v, 0, 14); }
  for (const r of B.piloti.rects) { const nx = Math.max(1, Math.round(r.w / 3600)), ny = Math.max(1, Math.round(r.h / 3600)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) lamp.cyl((r.x + r.w * (i + .5) / nx) * K, (zt - 15) * K, (r.y + r.h * (j + .5) / ny) * K, zt * K, .11, .11, 20); }
  // 바깥 띠: 2층 벽 마감을 보 밑까지 내린다
  const skin = P.g('floor', 1, M.skin); for (const r of runsOf(f1.loops)) for (const [a, b] of open(r, low)) if (b - a > 200) band(r, W.t / 2, W.split, zb - 20, f1.z0 + 1, [], skin, skin, skin, [a <= 1 ? a - (r.c0 > 0 ? W.t / 2 : 0) : a, b >= r.len - 1 ? b + (r.c1 > 0 ? W.split : 0) : b]);
  const e = POST / 2; for (const [x, y] of B.posts) { const r = { x: x - e, y: y - e, w: POST, h: POST }; boxOf(posts, r, -project.house.foundation.depth, zb); boxOf(sp, r, -project.house.foundation.depth, zb); for (const a of [-1, 1]) for (const c of [-1, 1]) boxOf(guard, { x: x + a * (e - 30) - 42, y: y + c * (e - 30) - 42, w: 84, h: 84 }, 30, 1000); }
  const line = P.g('outside', 0, S([ST.done, 'line'])), stop = P.g('outside', 0, S([ST.done, 'curb']));
  for (const t of B.stalls) { frameLine(boxPts(t.box), (a, b) => stripe(line, a, b, .026)); const v = t.dir === 'S' || t.dir === 'N', b = t.box, g = t.dir === 'S' || t.dir === 'E'; for (const k of [.28, .72]) boxOf(stop, v ? { x: b.x + b.w * k - 300, y: g ? b.y + 500 : b.y + b.h - 600, w: 600, h: 120 } : { x: g ? b.x + 500 : b.x + b.w - 600, y: b.y + b.h * k - 300, w: 120, h: 600 }, 10, 110); }
}
const boxPts = b => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
const frameLine = (p, f) => p.forEach((a, i) => f(a, p[(i + 1) % p.length]));
const stripe = (g, a, b, y) => g.beam([a[0] * K, y, a[1] * K], [b[0] * K, y, b[1] * K], .09, .008);
/** 외곽선 가운데 1층 벽이 받치지 않는 구간 */
function open(r, low) { const h = !!r.dx; let out = [[0, r.len]]; for (const q of low) { const c = h ? r.p[1] : r.p[0]; if (h ? c < q.y || c > q.y + q.h : c < q.x || c > q.x + q.w) continue; const s = h ? [q.x - r.p[0], q.x + q.w - r.p[0]].map(v => v * r.dx) : [q.y - r.p[1], q.y + q.h - r.p[1]].map(v => v * r.dy), [a, b] = s.sort((m, n) => m - n); out = out.flatMap(([m, n]) => [[m, Math.min(n, a)], [Math.max(m, b), n]].filter(v => v[1] - v[0] > 1)); } return out; }

/** 둘레에 놓을 주차 칸(대지 좌표 mm)과 차 몇 대 → {yard:[네 점], cars:[{c,n}] m} */
export function parkPlan(project, d) {
  const L = parkingLayout(project, d), cars = [], put = (p, k) => { const a = [p[1][0] - p[0][0], p[1][1] - p[0][1]], b = [p[3][0] - p[0][0], p[3][1] - p[0][1]], la = Math.hypot(...a), lb = Math.hypot(...b), v = la > lb ? a.map(q => q / la) : b.map(q => q / lb); cars.push({ c: [p.reduce((s, q) => s + q[0] / 4, 0) * K, p.reduce((s, q) => s + q[1] / 4, 0) * K], n: k ? v.map(q => -q) : v }); };
  L.under.forEach((p, i) => { if (i % 2 === 0 && cars.length < 3) put(p, i % 4); }); L.yard.forEach((p, i) => { if (i % 2 === 0 && cars.length < 3) put(p, 0); }); return { yard: L.yard, cars };
}
export function yardLines(G, yard) { for (const p of yard) { G('path', 'paver').face(p.map(q => [q[0] * K, .014, q[1] * K]), [0, 1, 0]); frameLine(p, (a, b) => stripe(G('path', 'line'), a, b, .028)); } }

/** 가게 간판: 금속 테 상자 + 앞면 글자 */
export function buildSigns(P, project, d) {
  const N = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }; for (const s of signsOf(project, d)) { const w = s.w, h = w.dir === 'h', n = N[w.face], r = { p: h ? [0, w.at] : [w.at, 0], dx: h ? 1 : 0, dy: h ? 0 : 1, nx: n[0], ny: n[1] }, len = Math.min(s.len, s.h * 7), a = s.c - len / 2, b = s.c + len / 2, D = w.thick / 2;
    P.key = P.walls.of.get(w); rbox(P.g('wallskin', s.floor, S([ST.done, 'dark'])), r, a, b, D + 20, D + 150, s.z, s.z + s.h); const flip = h ? n[1] < 0 : n[0] > 0, u = flip ? [1, 0, 0, 1] : [0, 1, 1, 0], k = len / s.h;
    P.g('wallskin', s.floor, S([ST.done, `sign:${Math.round(k * 10) / 10}:${s.text.replace(/,/g, ' ')}`])).face([[a + 30, D + 175, s.z + 30], [b - 30, D + 175, s.z + 30], [b - 30, D + 175, s.z + s.h - 30], [a + 30, D + 175, s.z + s.h - 30]].map(q => at(r, ...q)), [n[0], 0, n[1]], [[u[0], 0], [u[1], 0], [u[2], 1], [u[3], 1]]); P.key = null; }
}

/** 유리문: 문틀은 금속, 문짝은 테 없는 유리에 위아래 금속 띠 */
export function glassDoorAt(P, f, w, o, r, c, W, movers, sw, v, nSign) {
  const ext = w.ext, from = ext ? ST.window : ST.interior, T = w.thick, z0 = f.z0, z1 = z0 + o.h, s0 = c - o.w / 2, s1 = c + o.w / 2, fr = P.g('opening', f.index, S([from, 'metal'])), dc = ext ? T / 2 - 90 : 0, J = 40, along = [r.dx, r.dy]; rbox(fr, r, s0, s0 + J, dc - 50, dc + 50, z0, z1); rbox(fr, r, s1 - J, s1, dc - 50, dc + 50, z0, z1); rbox(fr, r, s0, s1, dc - 50, dc + 50, z1 - J, z1);
  const tr = P.g('trim', f.index, S([ST.interior, 'inner'])); rbox(tr, r, s0, s0 + 12, -T / 2, T / 2, z0, z1); rbox(tr, r, s1 - 12, s1, -T / 2, T / 2, z0, z1); rbox(tr, r, s0, s1, -T / 2, T / 2, z1 - 12, z1); if (ext) rbox(fr, r, s0, s1, dc - 60, T / 2 + 10, z0 - 20, z0 + 6);
  const H = (o.h - J - 12) * K, y0 = (z0 + 8) * K, ang = (x, y) => Math.atan2(-y, x), leaf = (h, L) => { const g = new Geo(), gl = new Geo(); g.box(0, 0, -.016, L, .12, .016); g.box(0, H - .07, -.016, L, H, .016); gl.face([[.004, .12, 0], [L - .004, .12, 0], [L - .004, H - .07, 0], [.004, H - .07, 0]], [0, 0, 1]); for (const q of [-1, 1]) { g.box(L - .1, .75, q * .045, L - .07, 1.55, q * .07); for (const y of [.82, 1.46]) g.box(L - .095, y, 0, L - .075, y + .02, q * .05); }
    const dir = along.map(q => q * -h), a = ang(...dir), b = ang(...v), e = Math.atan2(Math.sin(b - a), Math.cos(b - a)), p = at(r, c + h * (o.w / 2 - J), dc, 0), pos = [p[0], y0, p[2]]; movers.push({ wall: P.key, parts: [['metal', g], ['glass', gl]], a0: { rot: a, pos }, a1: { rot: a + e * .94, pos }, floor: f.index, from, part: 'door', c: at(r, c, 0, z0), w: o.w * K, ext }); };
  if (o.w >= 1500) { leaf(-1, (o.w / 2 - J) * K - .004); leaf(1, (o.w / 2 - J) * K - .004); } else leaf(sw.h, (o.w - 2 * J) * K);
}
