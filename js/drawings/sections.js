// 단면도(A-401~). 자르는 위치는 frame.js sectionCuts(d) — 평면도의 A·B 표시와 같다.
// 가로 좌표 u: A(남북으로 자르고 동쪽을 봄)=y, B(동서로 자르고 북쪽을 봄)=x. 높이 z는 GL=0.
// 그리는 순서: 뒤에 보이는 외관 → 집 안을 흰색으로 지움 → 뒤쪽 문·계단 → 잘린 면(기초·벽·바닥·지붕).
import { ROOM_TYPES, roofInsul } from '../core/model.js';
import { LW, AREA, C, sheet, line, rect, poly, text, dimH, dimV, dimChain, scaleBar, hatch, viewTitle, pickScale, sectionCuts, table } from './frame.js';
import { bld, coldRoom, POST, BEAM } from './units.js';
import { layers, floorStack, stackT, sysOf, isFrame, nf, nt } from './details/common.js';
import { facade, heightMarks, ground, axisBubbles, openingFace, entrySteps, breaks, towerTop, extent, VIEWS, ROOF_FIN, FASCIA } from './elevations.js';
import { stairProfile, stairSheet } from './section/stairs.js';
import { wallSheet } from './section/wall.js';
import { liftCut, liftSheet } from './section/lift.js';
import { liftOf, liftShafts } from '../engine/lift.js';
import { roofFrame, joist, header, pitchOf } from './sys/struct-calc.js';

/** 구조 치수(대표값). 상세도 D-101·물량표와 같은 가정 */
export function build(project, d) {
  const H = project.house, sys = sysOf(project), frame = isFrame(sys), F = H.foundation, L = layers(sys, true, project.site.climate), roofIns = roofInsul(sys, project.site.climate), st0 = floorStack(sys, true, H.finishes.floor, project.site.climate), st1 = floorStack(sys, false, H.finishes.floor);
  const RF = roofFrame(project, d);
  return { sys, frame, L, T: L.reduce((a, l) => a + l.t, 0), S: L.find(l => l.struct), st0, st1, strip: !/매트|온통/.test(F.type), slabT: /매트|온통/.test(F.type) ? (F.thick || 300) : 150, ST: F.height - stackT(st0), depth: Math.max(F.depth || 900, 300),
    joist: frame ? joist(project, d, 'floor').mm : 210, pitch: pitchOf(project), RF, rafter: RF.rafter.mm, flatJ: RF.flat.mm, roofIns, ceilT: 19, span: RF.span, flatTop: frame ? 55 + roofIns : 260, plate: 18,
    deckT: frame ? RF.rafter.mm : 232 + 200 }; // deckT=지붕 널 윗면에서 뼈대 밑면까지. RC·조적은 슬래브 위에 단열 220+합판 12
}
/** 잘린 자리의 구간들. rects 중 c 를 지나는 것 → 합친 [a,b] */
export function spans(rects, axis, c) {
  const l = rects.filter(r => axis === 'x' ? c > r.x && c < r.x + r.w : c > r.y && c < r.y + r.h).map(r => axis === 'x' ? [r.y, r.y + r.h] : [r.x, r.x + r.w]).sort((a, b) => a[0] - b[0]), out = [];
  for (const [a, b] of l) { const q = out[out.length - 1]; if (q && a <= q[1] + 1) q[1] = Math.max(q[1], b); else out.push([a, b]); } return out;
}
export const minus = (list, cut) => list.flatMap(([a, b]) => { let parts = [[a, b]]; for (const [p, q] of cut) parts = parts.flatMap(([x, y]) => q <= x || p >= y ? [[x, y]] : [[x, p], [q, y]].filter(s => s[1] - s[0] > 1)); return parts; });

/** 한 단면 전체 SVG. T={X,Y,k} */
export function drawSection(project, d, cut, T, B = build(project, d)) {
  const { axis, at: c } = cut, side = axis === 'x' ? 'W' : 'S', V = VIEWS[side], { X, Y, k } = T, P = (u, z) => [X(u), Y(z)], H = project.house;
  const box = (u, z, w, h, o = {}) => { const q = { x: X(Math.min(u, u + w)), y: Y(z + h), w: Math.abs(w) * k, h: h * k }; return rect(q.x, q.y, q.w, q.h, { fill: o.fill || '#fff', w: o.w ?? LW.thin }) + (o.h ? hatch(q, o.h, { gap: o.gap, w: o.hw || 0.07, color: '#555' }) : ''); };
  const xy = u => axis === 'x' ? [c, u] : [u, c], perp = axis === 'x' ? 'h' : 'v', main = d.mainRoof, last = d.floors.length - 1, info = { rooms: [] };
  const floors = d.floors.map(f => ({ f, sp: spans(f.rects, axis, c), walls: f.walls.filter(w => w.dir === perp && c > w.a && c < w.b) }));
  const hole = r => !!ROOM_TYPES[r.type]?.noArea || r.type === 'stairs' || r.type === 'lift'; // 윗층 바닥이 없는 방
  const noFloor = f => spans(f.rooms.filter(hole), axis, c);
  const roofUnder = (r, u) => r.zAt(...xy(u)) - B.deckT * Math.hypot(1, r.pitch); // 서까래(슬래브) 밑면
  const pitchedTop = i => i === last && main && main.type !== '평지붕';
  let s = facade(project, d, side, T, { clip: axis === 'x' ? -c : c }).svg;
  if (!floors.some(q => q.sp.length)) return { svg: s, info };

  /* 1. 집 안 비우기 */
  floors.forEach(({ f, sp }, i) => sp.forEach(([a, b]) => { const p = a - B.T / 2 + 1, q = b + B.T / 2 - 1, us = pitchedTop(i) ? breaks(V, main, p, q) : [p, q];
    s += poly([P(p, i ? f.z0 : 0), ...us.map(u => P(u, pitchedTop(i) ? main.zAt(...xy(u)) : f.z1)), P(q, i ? f.z0 : 0)], { fill: '#fff', stroke: 'none' }); }));

  /* 2. 방 뒤쪽에 보이는 문·창, 방 이름 */
  floors.forEach(({ f }, i) => f.rooms.filter(r => axis === 'x' ? c > r.x && c < r.x + r.w : c > r.y && c < r.y + r.h).forEach(r => {
    const a = axis === 'x' ? r.y : r.x, b = a + (axis === 'x' ? r.h : r.w), far = axis === 'x' ? r.x + r.w : r.y, open = ROOM_TYPES[r.type]?.noArea; let g = '';
    f.walls.filter(w => w.dir !== perp && Math.abs(w.at - far) < 1).forEach(w => w.openings.forEach(o => { const u = axis === 'x' ? o.y : o.x; if (u < a || u > b) return; const h = Math.min(o.h, f.ceiling - (o.sill || 0));
      g += o.kind === 'open' ? rect(X(u - o.w / 2), Y(f.z0 + h), o.w * k, h * k, { w: LW.thin }) : !w.ext && o.kind === 'door' ? innerDoor(X(u - o.w / 2), Y(f.z0 + (o.sill || 0) + h), o.w * k, h * k, o, k) : openingFace(X(u - o.w / 2), Y(f.z0 + (o.sill || 0) + h), o.w * k, h * k, o, k); }));
    if (g) s += `<g opacity="0.5">${g}</g>`;
    if (r.type === 'stairs' && i < last) { const q = stairProfile(project, d, f, r, cut, T); s += q.svg; if (q.arr) { const [p, e] = q.arr; let z = d.floors[i + 1].z0; for (const l of B.st1) { s += box(p, z - l.t, e - p, l.t, { w: LW.hair }); z -= l.t; } s += box(p, z - B.joist, e - p, B.joist, { h: B.frame ? 'wood' : 'concrete', gap: B.frame ? 1.2 : 2, w: LW.main }); } }
    const mid = (a + b) / 2, w = (b - a) * k, z = f.z0 + (open ? 1000 : 1250); info.rooms.push({ name: r.name, mid });
    if (w > 6 && r.type !== 'lift') { s += text(X(mid), Y(z), r.name, { size: w < 14 ? 2.1 : 2.8, bold: true, bg: true }); if (w > 21 && !open && !(r.type === 'stairs' && i < last)) s += text(X(mid), Y(z) + 3.6, `천장 높이 ${nf(f.ceiling)}`, { size: 2.1, bg: true }); }
  }));

  /* 3. 기초 */
  const g0 = floors[0];
  g0.sp.forEach(([a, b]) => {
    const oa = a - B.T / 2 + (B.sys === '조적' ? 0 : -B.L[0].x0), ob = b + B.T / 2 - (B.sys === '조적' ? 0 : -B.L[0].x0), zb = B.ST - B.slabT; // 구조체 바깥선
    const con = { h: 'concrete', gap: 2, w: LW.thin }, grav = { h: 'gravel', gap: 1.3 };
    const inn = !B.strip ? 450 : B.sys === '조적' ? B.T - 19 : 200;
    s += box(oa + inn, zb - 350, ob - oa - 2 * inn, 200, grav) + box(oa + inn, zb - 150, ob - oa - 2 * inn, 50) + box(oa + inn, zb - 100, ob - oa - 2 * inn, 100, { h: 'insul', gap: 2 });
    if (B.strip) {
      const bearing = B.frame ? [] : g0.walls.filter(w => !w.ext).map(w => w.at), sw = B.sys === '조적' ? B.T - 19 : 200, fw = Math.max(600, sw + 300), cs = [[oa + sw / 2, sw, fw], [ob - sw / 2, sw, fw], ...bearing.map(m => [m, 200, 600])]; // 겉벽돌까지 받치는 폭
      cs.forEach(([m, , f]) => { s += box(m - f / 2 - 100, -B.depth - 250, f + 200, 200, grav) + box(m - f / 2 - 100, -B.depth - 50, f + 200, 50); });
      cs.forEach(([m, w, f]) => { s += box(m - w / 2, -B.depth + 250, w, zb + B.depth - 250, con) + box(m - f / 2, -B.depth, f, 250, con); });
      s += box(oa, zb, ob - oa, B.slabT, con);
    } else {
      [oa, ob - 450].forEach(m => { s += box(m - 100, -B.depth - 250, 650, 200, grav) + box(m - 100, -B.depth - 50, 650, 50); });
      s += poly([P(oa, B.ST), P(ob, B.ST), P(ob, -B.depth), P(ob - 450, -B.depth), P(ob - 450, zb), P(oa + 450, zb), P(oa + 450, -B.depth), P(oa, -B.depth)], { fill: '#fff', w: LW.cut })
        + hatch([P(oa, B.ST), P(ob, B.ST), P(ob, -B.depth), P(ob - 450, -B.depth), P(ob - 450, zb), P(oa + 450, zb), P(oa + 450, -B.depth), P(oa, -B.depth)], 'concrete', { gap: 2, w: 0.07, color: '#555' });
    }
  });
  if (B.sys !== '조적') g0.sp.forEach(([a, b]) => [[a - B.T / 2 - B.L[0].x0 - 50], [b + B.T / 2 + B.L[0].x0]].forEach(([u]) => { s += box(u, -500, 50, B.ST + 500, { h: 'insul', gap: 1 }); })); // 기초 옆 단열
  for (const q of entrySteps(project, d)) { const hit = axis === 'x' ? c > q.x && c < q.x + q.w : c > q.y && c < q.y + q.h; if (hit) s += box(axis === 'x' ? q.y : q.x, 0, axis === 'x' ? q.h : q.w, q.z, { h: 'concrete', gap: 2.4, w: LW.main }); }

  /* 4. 윗층 바닥·평지붕 구조 */
  const beamEnds = (a, b, z, h, along) => { // 목재·철골 장선: 길이로 잘리면 긴 띠, 끊어 잘리면 단면 상자
    if (!B.frame) return box(a, z, b - a, h, { h: 'concrete', gap: 2, w: LW.main });
    let o = box(a, z, b - a, h, { w: LW.main }); if (along) return o + line(X(a), Y(z + h / 2), X(b), Y(z + h / 2), { w: LW.hair, dash: 'center' });
    for (let u = a; u <= b - 38; u += B.pitch) o += rect(X(u), Y(z + h), Math.max(0.5, 38 * k), h * k, { w: LW.hair, fill: '#d9d5cc' });
    return o + rect(X(b - 38), Y(z + h), Math.max(0.5, 38 * k), h * k, { w: LW.hair, fill: '#d9d5cc' });
  };
  const r0 = i => d.floors[i].z1; // 그 층 평지붕 윗면
  const joistAlong = f => (axis === 'x') === (f.bbox.h <= f.bbox.w); // 장선은 집의 짧은 쪽으로 건넌다고 가정
  const flatRoof = (r, f) => spans(r.rects, axis, c).forEach(([a, b]) => { const zt = r.z0 - B.flatTop; s += beamEnds(a, b, zt - B.flatJ, B.flatJ, joistAlong(f)) + box(a, zt, b - a, B.flatTop, { h: 'insul', gap: 1.6 }) + line(X(a), Y(r.z0), X(b), Y(r.z0), { w: LW.cut }); });
  floors.forEach(({ f, sp }, i) => {
    if (i) minus(sp, noFloor(f)).forEach(([a, b]) => { const zt = f.z0 - stackT(B.st1) + (B.frame ? 18 : 0), zz = f.z0 - stackT(B.st1); s += beamEnds(a, b, zz - B.joist, B.joist, joistAlong(d.floors[i - 1])); if (B.frame) s += line(X(a), Y(zt), X(b), Y(zt), { w: LW.main }); });
    d.roofs.filter(r => r.level === i && r.type === '평지붕').forEach(r => flatRoof(r, f));
  });

  /* 5. 벽 */
  const under = (f, i, u) => { if (pitchedTop(i)) return roofUnder(main, u); const fl = d.roofs.find(r => r.level === i && r.type === '평지붕'); return fl ? f.z1 - B.flatTop - B.flatJ : f.z1; };
  const wallSeg = (w, L, sg, z0, top, capT = true, capB = true) => { let u = w.at - sg * w.thick / 2, o = ''; const solid = [P(u, z0), P(u, top(u)), P(u + sg * w.thick, top(u + sg * w.thick)), P(u + sg * w.thick, z0)]; o += poly(solid, { fill: '#fff', stroke: 'none' });
    for (const l of L) { const v = u + sg * l.t; if (l.t * k >= 0.12) { const pg = [P(u, z0), P(u, top(u)), P(v, top(v)), P(v, z0)]; const flat = Math.abs(top(u) - top(v)) < 1;
        if (l.h) o += hatch(flat ? { x: Math.min(X(u), X(v)), y: Y(top(u)), w: Math.abs(v - u) * k, h: (top(u) - z0) * k } : { x: Math.min(X(u), X(v)), y: Y(Math.min(top(u), top(v))), w: l.t * k, h: Math.max(0, Math.min(top(u), top(v)) - z0) * k }, l.h, { gap: l.h === 'insul' ? Math.max(1, l.t * k * 0.8) : l.h === 'concrete' ? 2 : l.h === 'wood' ? 0.8 : 0.9, w: 0.07, color: '#555' }); if (l.t >= 9) o += poly(pg, { w: l.struct ? LW.thin : LW.hair }); } u = v; }
    return o + line(...solid[0], ...solid[1], { w: LW.cut }) + line(...solid[3], ...solid[2], { w: LW.cut }) + (capT ? line(...solid[1], ...solid[2], { w: LW.cut }) : '') + (capB ? line(...solid[0], ...solid[3], { w: LW.cut }) : ''); };
  const Lin = layers(B.sys, false);
  const U = bld(project, d), walls0 = floors[0].walls;
  floors.forEach(({ f, walls }, i) => walls.forEach(w => {
    const sg = !w.ext ? 1 : w.rooms[0] ? -1 : 1, L = w.ext ? B.L : Lin, z0 = i ? f.z0 - (w.ext ? U.on && i === 1 && !walls0.some(q => Math.abs(q.at - w.at) < 1) ? stackT(B.st1) + B.joist : 0 : stackT(B.st1)) : B.ST; // sg: 바깥→안 방향
    const parapet = w.ext && d.roofs.find(r => r.level === i && r.type === '평지붕' && hitEdge(r, w, axis, c)), lim = w.ext ? 1e9 : i === last && !d.roofs.some(r => r.level === i && r.type === '평지붕') ? f.z0 + f.ceiling + 90 : i < last ? f.z1 - stackT(B.st1) - B.joist : f.z1 - 340;
    const top = u => Math.min(lim, w.ext ? (parapet ? f.z1 + 600 : pitchedTop(i) ? roofUnder(main, u) : f.z1) : under(f, i, u)), wt = () => 0;
    const o = w.openings.find(o => Math.abs((axis === 'x' ? o.x : o.y) - c) < o.w / 2);
    const ct = !w.ext || i === last || !!parapet, cb = !w.ext || i === 0 || (U.on && i === 1 && !walls0.some(q => Math.abs(q.at - w.at) < 1)); // 층이 이어지는 외벽은 사이에 굵은 선을 긋지 않는다
    if (!o) { s += wallSeg(w, L, sg, z0, top, ct, cb); }
    else { const a = f.z0 + (o.sill || 0), h = Math.min(a + o.h, top(w.at) - 40), x0 = X(w.at - w.thick / 2), W = w.thick * k;
      s += rect(x0, Y(h), W, (h - z0) * k, { fill: '#fff', stroke: 'none' });
      if (o.sill) s += wallSeg(w, L, sg, z0, () => a, true, cb); else { let z = f.z0; for (const l of i ? B.st1 : B.st0) { s += box(w.at - w.thick / 2, z - l.t, w.thick, l.t, { h: l.h === 'gravel' ? null : l.h, gap: l.h === 'insul' ? 1.4 : 0.7, w: LW.hair }); z -= l.t; } s += line(x0, Y(f.z0), x0 + W, Y(f.z0), { w: LW.main }); } // 문 밑은 바닥층이 이어진다
      s += wallSeg(w, L, sg, h, top, ct);
      if (B.frame && o.kind !== 'open' || w.ext) { const hh = Math.min(B.frame ? header(project, d, f, o).h : 0, top(w.at) - h - 80), S = L.find(l => l.struct); if (hh > 60 && S && B.frame) { const p = w.at + sg * (S.x0 - L[0].x0 - w.thick / 2); s += box(p, h, sg * S.t, hh, { h: 'wood', gap: 0.7, w: LW.main }); } } // 창 위 보(헤더)
      if (o.kind === 'window') { const fw = Math.max(110 * k, 1), m = X(w.at); s += line(x0, Y(a), x0, Y(h), { w: LW.hair }) + line(x0 + W, Y(a), x0 + W, Y(h), { w: LW.hair });
        [[a, 60], [h - 60, 60]].forEach(([z, t]) => { s += rect(m - fw / 2, Y(z + t), fw, t * k, { w: LW.main, fill: '#bbb' }); }); [-0.25, 0.25].forEach(q => { s += line(m + q * fw, Y(a + 60), m + q * fw, Y(h - 60), { w: LW.thin }); });
        const out = w.at - sg * w.thick / 2; s += poly([P(out - sg * 40, a - 25), P(out - sg * 40, a - 5), P(w.at, a + 5), P(w.at, a - 10)], { fill: '#666', w: LW.hair }); }
      else if (o.kind === 'door') s += rect(X(w.at) - 0.4, Y(h), 0.8, (h - a) * k, { w: LW.thin, fill: '#ddd' }) + line(x0, Y(a), x0, Y(h), { w: LW.hair }) + line(x0 + W, Y(a), x0 + W, Y(h), { w: LW.hair });
      else s += line(x0, Y(a), x0, Y(h), { w: LW.hair }) + line(x0 + W, Y(a), x0 + W, Y(h), { w: LW.hair });
    }
    if (parapet) s += box(w.at - w.thick / 2 - 30, f.z1 + 600, w.thick + 60, 50, { fill: '#888', w: LW.main });
  }));

  // 콘크리트 슬래브는 벽 골조와 한 덩어리: 벽 안쪽 마감을 끊고 이어 준다
  if (!B.frame) floors.forEach(({ f, walls }, i) => walls.filter(w => w.ext).forEach(w => {
    const sg = w.rooms[0] ? -1 : 1, z = i < last && floors[i + 1].sp.some(([p, q]) => Math.abs(p - w.at) < 1 || Math.abs(q - w.at) < 1) && !noFloor(floors[i + 1].f).some(([p, q]) => { const m = w.at + sg * 200; return m > p && m < q; }) ? [f.z1 - stackT(B.st1) - B.joist, B.joist]
      : d.roofs.some(r => r.level === i && r.type === '평지붕' && hitEdge(r, w, axis, c)) ? [r0(i) - B.flatTop - B.flatJ, B.flatJ] : null;
    if (!z) return; const u = w.at + sg * (B.S.x0 - B.L[0].x0 - w.thick / 2), e = w.at + sg * (w.thick / 2 + 12), q = { x: Math.min(X(u), X(e)) + 0.05, y: Y(z[0] + z[1]) + 0.18, w: Math.abs(e - u) * k - 0.1, h: z[1] * k - 0.36 };
    s += rect(q.x, q.y, q.w, q.h, { fill: '#fff', stroke: 'none' }) + hatch(q, 'concrete', { gap: 2, w: 0.07, color: '#555' }); }));

  if (U.on && last > 0) spans(U.piloti.rects, axis, c).forEach(([a, b]) => { // 필로티 천장: 슬래브 밑 바깥 단열 + 마감, 기둥 줄마다 보
    const zb = d.floors[1].z0 - stackT(B.st1) - B.joist, edge = v => walls0.some(w => Math.abs(w.at - v) < 1) ? B.T / 2 : 0, p = a + edge(a), q = b - edge(b), us = [...new Set(U.posts.map(t => axis === 'x' ? t[1] : t[0]))].filter(u => u > a - 300 && u < b + 300); s += box(p, zb - 150, q - p, 150, { h: 'insul', gap: 1.4 }) + box(p, zb - 165, q - p, 15, { fill: '#ddd' });
    us.forEach(u => { const m = Math.max(a + 200, Math.min(b - 200, u)); s += box(m - 200, zb - BEAM + B.joist, 400, BEAM - B.joist, { h: 'concrete', gap: 2, w: LW.cut }); }); if ((q - p) * k > 24) { s += text(X((p + q) / 2), Y(zb / 2), '필로티 주차장', { size: 2.8, bold: true, bg: true }) + dimV(Y(zb - 165), Y(0), X(p + (q - p) * .82), nf(zb - 165)); }
    U.posts.filter(t => Math.abs((axis === 'x' ? t[0] : t[1]) - c) < POST / 2).forEach(t => { const m = axis === 'x' ? t[1] : t[0]; if (m > a - 300 && m < b + 300) s += box(m - POST / 2, -B.depth, POST, zb - BEAM + B.joist + B.depth, { h: 'concrete', gap: 2, w: LW.cut }); }); });

  const shafts = liftShafts(d).filter(q => axis === 'x' ? c > q.x && c < q.x + q.w : c > q.y && c < q.y + q.h);
  /* 6. 바닥 난방층·천장(방마다 벽 안쪽에서 안쪽까지) */
  floors.forEach(({ f, sp, walls }, i) => f.rooms.filter(r => axis === 'x' ? c > r.x && c < r.x + r.w : c > r.y && c < r.y + r.h).forEach(r => {
    const a = axis === 'x' ? r.y : r.x, b = a + (axis === 'x' ? r.h : r.w), wt = v => { const w = walls.find(w => Math.abs(w.at - v) < 1); return w ? w.thick / 2 : 0; }, p = a + wt(a), q = b - wt(b), t = ROOM_TYPES[r.type] || {}; if (r.type === 'lift') return;
    if (!(i && hole(r))) { let z = f.z0; for (const l of i ? B.st1 : B.st0) { s += box(p, z - l.t, q - p, l.t, { h: l.h === 'gravel' ? null : l.h, gap: l.h === 'insul' ? 1.4 : 0.7, w: LW.hair, fill: l.h === 'gravel' ? '#eee' : '#fff' });
      if (l.pipe && r.type !== 'stairs' && !coldRoom(project, d, r.id)) for (let u = p + 120; u < q - 40; u += 200) s += `<circle cx="${X(u).toFixed(2)}" cy="${Y(z - l.t + 15).toFixed(2)}" r="0.2" fill="#c0392b"/>`; z -= l.t; }
      s += line(X(p), Y(f.z0), X(q), Y(f.z0), { w: LW.main }); }
    minus([[p, q]], i < last ? noFloor(floors[i + 1].f) : []).forEach(([p, q]) => { const cz = Math.min(f.z0 + f.ceiling, Math.min(under(f, i, p), under(f, i, q)) - (pitchedTop(i) && B.frame ? 75 : 25)); s += box(p, cz, q - p, 19, { w: LW.thin, fill: '#ddd' });
      if (pitchedTop(i) && main.type !== '외쪽' && B.frame) s += box(p, cz + 19, q - p, 38, { w: LW.hair }); });
  }));

  /* 7. 경사지붕 */
  if (main && main.type !== '평지붕') spans(main.cover, axis, c).forEach(([a, b]) => {
    const us = breaks(V, main, a, b), z = u => main.zAt(...xy(u)), un = u => roofUnder(main, u), band = (f1, f2) => [...us.map(u => P(u, f1(u))), ...[...us].reverse().map(u => P(u, f2(u)))];
    s += poly(band(u => z(u) + ROOF_FIN, un), { fill: '#fff', w: LW.cut });
    const st = u => un(u) + B.rafter * Math.hypot(1, main.pitch); if (!B.frame) s += hatch(band(st, un), 'concrete', { gap: 2, w: 0.07, color: '#555' }) + poly(us.map(u => P(u, st(u))), { close: false, w: LW.main });
    s += poly(us.map(u => P(u, z(u))), { close: false, w: LW.main }) + poly(us.map(u => P(u, z(u) - 12)), { close: false, w: LW.hair });
    for (let j = 0; j < us.length - 1; j++) if (B.frame && Math.abs(z(us[j + 1]) - z(us[j])) < 5) for (let u = us[j] + 40; u < us[j + 1] - 30; u += B.pitch) s += rect(X(u), Y(z(u) - 12), Math.max(0.5, 38 * k), (z(u) - 12 - un(u)) * k, { w: LW.hair, fill: '#d9d5cc' }); // 서까래가 끊어 잘린 자리
    const wave = (p, q, lo, hi) => { const n = Math.max(2, Math.round((q - p) / 110)), pts = []; for (let i = 0; i <= n; i++) { const u = p + (q - p) * i / n; const h = hi(u); if (h > lo(u) + 20) pts.push(P(u, i % 2 ? h : lo(u))); } return poly(pts, { close: false, w: 0.08, color: '#666' }); };
    const tf = floors[last];
    tf.sp.forEach(([p, q]) => { const x0 = p + B.T / 2, x1 = q - B.T / 2, cz = tf.f.z0 + tf.f.ceiling + 19;
      const bs = breaks(V, main, x0, x1), sl = Math.hypot(1, main.pitch); // 단열은 지붕 경사를 따라간다(D-104, 물량표, 에너지 화면과 같음)
      if (B.frame) s += wave(x0, x1, u => un(u) + 10, u => z(u) - 55 * sl) + poly([...bs.map(u => P(u, un(u))), ...[...bs].reverse().map(u => P(u, un(u) - B.roofIns * sl))], { w: LW.hair, fill: '#ddd' }); });
    if (!B.frame) s += wave(a + 60, b - 60, u => st(u) + 5, u => z(u) - 17);
    // 처마 끝: 옆판 + 처마 밑판
    const wl = tf.walls.filter(w => w.ext);
    [[a, 1], [b, -1]].forEach(([e, g]) => { const w = wl.filter(w => g > 0 ? w.at > e - 1 : w.at < e + 1).sort((p, q) => Math.abs(p.at - e) - Math.abs(q.at - e))[0]; if (!w || main.overhang < 50) return; const f = w.at - g * w.thick / 2, zl = un(e);
      s += box(e, zl - 15, g * 25, z(e) - zl + 20, { fill: '#999', w: LW.thin }); const rise = z(e + g * 50) - z(e); if (B.frame && rise >= -1 && Math.abs(f - e) > 60) s += box(Math.min(e, f), zl - 12, Math.abs(f - e), 12, { fill: '#ddd', w: LW.thin }); });
    if (main.type !== '외쪽') { const m = us.reduce((p, u) => z(u) > z(p) ? u : p, us[0]); const mid = us.filter(u => Math.abs(z(u) - z(m)) < 1); if (mid.length === 1 && m > a && m < b && B.frame) s += box(m - 45, un(m) - 60, 90, 300, { h: 'wood', gap: 0.7, w: LW.main }); } // 용마루보
  });
  shafts.forEach(q => { s += liftCut(q, axis, T, B.ST); });
  return { svg: s, info };
}
/** 이 외벽 위에 평지붕 난간벽이 있는가 */
function hitEdge(r, w, axis, c) { const inn = w.rooms[0] ? -60 : 60, [x, y] = axis === 'x' ? [c, w.at + inn] : [w.at + inn, c]; return r.rects.some(q => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h); }

/** 단면 뒤쪽에 보이는 실내 문. 여닫이는 민판, 미닫이는 문짝 한 장, 중문은 유리 두 짝 */
function innerDoor(x, y, w, h, o, k) {
  const st = String(o.style || ''), f = Math.min(Math.max(40 * k, 0.45), w / 8), fr = rect(x, y, w, h, { w: LW.main, fill: '#fff' }) + rect(x + f, y + f, w - 2 * f, h - f, { w: LW.thin, fill: '#f4f3f0' });
  if (/중문|유리/.test(st)) return fr + [0, 1].map(i => rect(x + f * 1.6 + i * (w - 2 * f) / 2, y + 2 * f, (w - 2 * f) / 2 - 1.2 * f, h - 3.6 * f, { w: LW.hair, fill: '#f1f4f5' })).join('') + line(x + w / 2, y + f, x + w / 2, y + h, { w: LW.thin });
  const s = o.flip & 1 ? 1 : -1; return fr + line(x + w / 2 - s * w * .34, y + h * .5, x + w / 2 - s * w * .34, y + h * (/미닫이|미서기|슬라이|포켓/.test(st) ? .64 : .53), { w: LW.main });
}

/** 부위별 층 구성표 */
function layerTable(project, d, B, x, y, w) {
  const H = project.house, fin = H.finishes, names = l => l.filter(i => i.t >= 1).map(nt).join(' + '), flat = d.mainRoof?.type === '평지붕';
  const struct = { 목구조: `서까래 ${B.RF.rafter.s.replace('x', '×')} @${B.pitch}`, 경량철골: `C형강 서까래 ${B.rafter} @${B.pitch}`, 철근콘크리트: '철근콘크리트 경사 슬래브 200', 조적: '철근콘크리트 경사 슬래브 200' }[B.sys];
  const roof = flat ? `노출 방수시트 + ${B.frame ? `바탕판 12 + 비드법 2종 ${B.roofIns} + 방습층 + 경사 바탕(물매 1/50) 평균 30 + OSB 18 + 장선 ${B.flatJ}(사이 글라스울 R37)` : '비드법 2종 220(110 두 겹) + 방습층 + 경사 모르타르(물매 1/50) 평균 30 + 철근콘크리트 슬래브 200'} + 천장 석고보드 2겹 19`
    : `${fin.roof} + 통기 쫄대·방수시트 + ${B.frame ? `OSB 11 + ${struct}(사이 글라스울 R37, 위쪽 통기 40) + 비드법 2종 ${B.roofIns} + 방습층` : `합판 12 + 비드법 2종 220(110 두 겹) + ${struct}`} + 천장 석고보드 2겹 19`;
  const rows = [['지붕', '밖→안', roof], ['외벽', '밖→안', names(B.L)], ['안벽', '양쪽', names(layers(B.sys, false))], ['1층 바닥', '위→아래', `${names(B.st0)} + PE 필름 + ${H.foundation.type} 콘크리트 ${B.slabT} + XPS 100 + 버림 50 + 잡석 200`]];
  if (d.floors.length > 1) rows.splice(3, 0, ['윗층 바닥', '위→아래', `${names(B.st1)} + ${B.frame ? `장선 ${B.joist} @${B.pitch}(사이 흡음재)` : '철근콘크리트 슬래브 210'} + 아래층 천장 석고보드 19`]);
  return table(x, y, [{ w: 20, label: '부위', align: 'middle' }, { w: 16, label: '순서', align: 'middle' }, { w: w - 36, label: '층 구성(두께 mm)' }], rows, { size: 2.3 });
}

export function sheets(project, d) {
  if (!d.footprint.length) return [];
  const B = build(project, d), cuts = sectionCuts(d), top = towerTop(d) + 100, low = B.depth + 250, out = [], LEFT = 22, RIGHT = 46, TAB = 52, UNDER = 32, list = [40, 50, 60, 80, 100, 150, 200, 300];
  const long = d.floors[0].bbox.w >= d.floors[0].bbox.h ? 'B' : 'A';
  const notes = [
    '자른 자리는 1층 평면도의 A·B 표시와 같다. 굵은 선이 잘린 면, 가는 선은 뒤에 보이는 것.',
    '높이는 집 앞 땅(G.L ±0) 기준. 바닥 높이는 마감면, 처마·용마루는 지붕 널(바탕면) 기준.',
    `기초 바닥 깊이 ${nf(B.depth)}은 입력값. 그 지역에서 땅이 어는 깊이(동결심도)보다 깊어야 한다. 지역값은 구조기술사·지자체에 확인 필요.`,
    '구조 부재 크기는 대표값(기준값, 확인 필요). 구조계산서와 구조도(S)가 먼저다.',
    '단열 두께는 대지 지역의 에너지절약설계기준 열관류율로 확정. 에너지 검토 화면에서 확인.',
    '빨간 점은 온수 난방관 @200. 욕실·다용도실 바닥은 방수층을 넣고 20~50 낮춰 시공.',
    ...(d.floors[0].z0 < 450 && B.frame ? ['목조 바닥(나무 장선)으로 1층을 띄우면 지면에서 450 이상 필요. 이 집은 콘크리트 기초판이라 방습 필름으로 대신함(피난·방화규칙 제18조, 2026-12-30 확인. 관할 확인).'] : []),
    ...(d.floors.length > 1 ? ['계단 통로 높이는 2,100 이상, 높이 1m 넘는 계단은 양옆 난간(피난·방화규칙 제15조, 2026-12-30 확인).'] : []),
    ...(bld(project, d).on ? ['가게와 공용 계단·복도에는 난방관을 안 깐다. 세대 위아래 바닥은 슬래브 210 이상+완충재로 층간소음 기준을 맞춘다(D-112).'] : []),
    ...(bld(project, d).posts.length ? ['필로티 위 바닥은 바깥공기에 닿는 바닥이라 슬래브 밑을 단열한다. 기둥·보 크기는 구조계산으로 정한다.'] : []),
    ...(d.roofs.some(r => r.type === '평지붕') ? ['사람이 드나드는 옥상·테라스 난간은 바닥에서 1.2m 이상(건축법 시행령 제40조).'] : [])
  ];
  ['A', 'B'].forEach((key, i) => {
    const cut = cuts[key], side = cut.axis === 'x' ? 'W' : 'S', st = entrySteps(project, d); let [a, b] = extent(d, side);
    st.forEach(q => { const [p, r] = cut.axis === 'x' ? [q.y, q.y + q.h] : [q.x, q.x + q.w]; a = Math.min(a, p); b = Math.max(b, r); });
    const n = pickScale(b - a, top + low, AREA.w - LEFT - RIGHT, AREA.h - TAB - UNDER - 6, list), k = C(n), w = (b - a) * k, ox = AREA.x + LEFT + (AREA.w - LEFT - RIGHT - w) / 2, free = AREA.h - TAB - UNDER - 6 - (top + low) * k, gy = AREA.y + 6 + Math.max(0, free / 2) + top * k;
    const T = { k, X: u => ox + (u - a) * k, Y: z => gy - z * k }, r = drawSection(project, d, cut, T, B), yb = T.Y(-low);
    const f0 = spans(d.floors[0].rects, cut.axis, cut.at); let g0 = ox - 5, soil = '';
    f0.forEach(([p, q]) => { const p1 = T.X(p - B.T / 2), q1 = T.X(q + B.T / 2); if (p1 > g0) soil += ground(g0, p1, gy); g0 = q1; }); soil += ground(g0, ox + w + 5, gy);
    let body = (f0.length ? soil + r.svg : r.svg + ground(ox - 5, ox + w + 5, gy)) + heightMarks(d, T, ox, ox + w, { low: -B.depth });
    if (f0.length) { g0 = ox - 5; f0.forEach(([p, q]) => { body += line(g0, gy, T.X(p - B.T / 2), gy, { w: 0.7 }); g0 = T.X(q + B.T / 2); }); body += line(g0, gy, ox + w + 5, gy, { w: 0.7 }); }
    const us = [...new Set(d.floors.flatMap(f => f.walls.filter(q => q.dir === (cut.axis === 'x' ? 'h' : 'v') && cut.at > q.a && cut.at < q.b).map(q => q.at)))].sort((p, q) => p - q), xs = us.map(T.X), y1 = yb + 7;
    if (us.length > 1) { if (us.length > 2) body += dimChain('h', xs, y1, null, { k, from: yb }); const y2 = us.length > 2 ? y1 + 5.5 : y1; body += dimH(xs[0], xs[xs.length - 1], y2, nf(us[us.length - 1] - us[0]), { from: us.length > 2 ? y1 : yb }) + axisBubbles(d, side, T, us, y2 + 4.4); }
    const ttl = `${key === long ? '종' : '횡'}단면도(${key}-${key}')`; body += viewTitle(ox + w / 2, y1 + 18, ttl, `1:${n}`) + scaleBar(AREA.x + 6, y1 + 20, k);
    const tb = layerTable(project, d, B, AREA.x + 4, 0, AREA.w - 8); body += `<g transform="translate(0 ${(AREA.y + AREA.h - tb.h - 1).toFixed(2)})">${tb.svg}</g>`;
    out.push(sheet({ id: `sec-${key.toLowerCase()}`, no: `A-40${i + 1}`, title: ttl, scale: `1:${n}`, project, body, notes }));
  });
  if (d.mainRoof) out.push(wallSheet(project, d, B, 'A-403'));
  const st = d.floors.slice(0, -1).map(f => ({ f, r: f.rooms.find(r => r.type === 'stairs') })).find(q => q.r); if (st) out.push(stairSheet(project, d, st.f, st.r, B, 'A-404'));
  const lift = liftOf(d); if (lift) out.push(liftSheet(project, d, lift, B, 'A-405'));
  return out;
}
