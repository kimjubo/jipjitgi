// 입면도(A-301~). 보는 방향마다 보이는 면을 "먼 것부터" 겹쳐 그려서(화가 알고리즘) 가림을 처리한다.
// 화면 좌표: u=화면 가로(실제 mm), dep=보는 사람 쪽으로 가까울수록 큰 값, z=높이(GL=0).
// 지붕 높이 약속: model 의 zAt(x,y)=지붕 바탕면(널 윗면). 마감재는 그 위, 서까래는 그 아래.
import { outlineLoops } from '../core/model.js';
import { roofGeom, cutPoly } from './axon.js';
import { liftShafts } from '../engine/lift.js';
import { bld, signsOf, POST, BEAM } from './units.js';
import { sysOf, isFrame } from './details/common.js';
import { LW, AREA, C, sheet, line, rect, poly, circle, text, dimH, dimV, dimChain, level, scaleBar, hatch, hatchLines, viewTitle, pickScale, openingTags, axes } from './frame.js';

const num = v => Math.round(v).toLocaleString('en-US');
export const ROOF_FIN = 30;     // 지붕 마감 두께(널 위)
/** 벽 구성대로 보이는 겉 재료. 조적은 치장벽돌이 겉이라 사이딩을 골라도 벽돌로 그린다 */
export const skin = p => sysOf(p) === '조적' && !/벽돌/.test(p.house.finishes?.ext || '') ? '치장벽돌' : p.house.finishes?.ext;
export const FASCIA = 200;      // 처마 옆판(페이샤) 높이
export const PARAPET_RAIL = 1200; // 드나드는 옥상 난간 높이: 건축법 시행령 제40조 1.2m 이상(2026-12-30 검색 확인)

/* ---------- 보는 방향 ---------- */
// 도면 기준 S=아래쪽. u,dep ↔ x,y 변환
export const VIEWS = {
  S: { side: 'S', name: '정면도', u: (x, y) => x, dep: (x, y) => y, xy: (u, t) => [u, t] },
  N: { side: 'N', name: '배면도', u: (x, y) => -x, dep: (x, y) => -y, xy: (u, t) => [-u, -t] },
  W: { side: 'W', name: '좌측면도', u: (x, y) => y, dep: (x, y) => -x, xy: (u, t) => [-t, u] },
  E: { side: 'E', name: '우측면도', u: (x, y) => -y, dep: (x, y) => x, xy: (u, t) => [t, -u] }
};
/** 도면의 아래(S)가 실제로는 어느 쪽인가. 대지 북쪽 각도 반영 → '남','남동'… */
export function realDir(project, side) {
  const [ox, oy] = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }[side], a = (project.site?.north || 0) * Math.PI / 180;
  const ny = oy * Math.cos(a) - ox * Math.sin(a), nx = ox * Math.cos(a) + oy * Math.sin(a), deg = Math.atan2(nx, -ny) * 180 / Math.PI; // 북=0, 시계방향
  return ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][((Math.round(deg / 45) % 8) + 8) % 8];
}
/** 외곽 고리에서 side 를 바라보는 변만 → [{a,b,dep}] (u 구간, 깊이) */
export function edgesFacing(loops, side) {
  const V = VIEWS[side], out = [];
  for (const l of loops) l.forEach((p, i) => { const q = l[(i + 1) % l.length], dx = q[0] - p[0], dy = q[1] - p[1];
    if ((dx > 0 ? 'N' : dx < 0 ? 'S' : dy > 0 ? 'E' : 'W') !== side) return;
    const u1 = V.u(...p), u2 = V.u(...q); out.push({ a: Math.min(u1, u2), b: Math.max(u1, u2), dep: V.dep(...p) }); });
  return out;
}
const hit = (rects, x, y) => rects.some(r => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
/** 구간 [a,b]를 rects 경계로 잘라 test(중간u)가 참인 것만 이어 붙인다 */
function split(a, b, cuts, test) {
  const c = [a, ...cuts.filter(v => v > a && v < b).sort((p, q) => p - q), b], out = [];
  for (let i = 0; i < c.length - 1; i++) { if (c[i + 1] - c[i] < 1 || !test((c[i] + c[i + 1]) / 2)) continue;
    const l = out[out.length - 1]; if (l && l[1] === c[i]) l[1] = c[i + 1]; else out.push([c[i], c[i + 1]]); }
  return out;
}
const rectU = (V, r) => [V.u(r.x, r.y), V.u(r.x + r.w, r.y + r.h)];
const rectDep = (V, r) => { const a = V.dep(r.x, r.y), b = V.dep(r.x + r.w, r.y + r.h); return [Math.min(a, b), Math.max(a, b)]; };

/* ---------- 마감 무늬 ---------- */
const n2 = v => Math.round(v * 100) / 100;
/** 선 여러 개를 path 하나로(파일 크기 절약). ls=[[x1,y1,x2,y2]] */
const strokes = (ls, pen) => ls.length ? `<path d="${ls.map(l => `M${n2(l[0])} ${n2(l[1])}L${n2(l[2])} ${n2(l[3])}`).join('')}" fill="none" stroke="${pen.color}" stroke-width="${pen.w}"/>` : '';
/** 외벽 마감 → 무늬. 실제 치수로 긋되 종이에서 0.9mm보다 촘촘하면 몇 줄씩 건너뛴다 */
export function wallPattern(pts, name, k) {
  const pen = { w: 0.08, color: '#8a8a8a' }, n = String(name || ''), step = mm => { let g = mm * k; while (g < 0.9) g *= 2; return g; };
  const L = (deg, mm) => strokes(hatchLines(pts, deg, step(mm)), pen);
  if (/벽돌|조적/.test(n)) { // 막힌줄눈: 가로줄 + 줄마다 반 장 어긋난 세로줄
    const g = step(67), w = Math.max(g * 2.4, 200 * k); const v = [];
    hatchLines(pts, 90, w / 2).forEach(([x, y1, , y2]) => { const i = Math.round(x / (w / 2)), lo = Math.min(y1, y2), hi = Math.max(y1, y2);
      for (let j = Math.ceil(lo / g); (j + 1) * g <= hi; j++) if ((i + j) % 2 === 0) v.push([x, j * g, x, (j + 1) * g]); });
    return L(0, 67) + strokes(v, pen);
  }
  if (/징크|금속|강판|메탈|리얼/.test(n)) return L(90, 430);
  if (/목재|우드|탄화|루나|적삼목|세로/.test(n)) return L(90, 140);
  if (/스타코|스터코|페인트|도장|드라이비트|미장|테라/.test(n)) return hatch(pts, 'gravel', { gap: 5, w: 0.05, color: '#aaa' });
  if (/노출|콘크리트/.test(n)) return L(0, 900) + L(90, 1800);
  if (/석재|화강|대리석|현무|타일|세라믹|패널|큐블럭/.test(n)) return L(0, 600) + L(90, 1200);
  return L(0, 180); // 사이딩 겹침 간격
}
function roofPattern(pts, name, k, edge) {
  const pen = { w: 0.08, color: '#777' }, n = String(name || ''), g = mm => Math.max(1.1, mm * k), H = (deg, gap) => strokes(hatchLines(pts, deg, gap), pen);
  if (edge) return '';
  if (/싱글/.test(n)) return H(0, g(145));
  if (/기와/.test(n)) return H(0, g(330)) + H(90, g(300));
  if (/강판|징크|금속|메탈/.test(n)) return H(90, g(430));
  return H(0, g(300));
}

/* ---------- 창호 ---------- */
/** 입면 창호. (x,y)=왼쪽 위 종이mm. flip이면 여는 쪽 반대. 점선이 모이는 꼭짓점=경첩 쪽 */
export function openingFace(x, y, w, h, o, k, mirror = false) {
  const st = String(o.style || ''), f = Math.min(Math.max(50 * k, 0.55), w / 6), G = '#f1f4f5'; let s = '';
  const flip = !!o.flip !== mirror, dash = { w: LW.hair, dash: 'hidden' };
  if (o.kind === 'open') return rect(x, y, w, h, { w: LW.main, fill: '#e3e3e0' });
  if (o.kind === 'door') {
    s += rect(x, y, w, h, { w: LW.main, fill: '#fff' }) + rect(x + f, y + f, w - 2 * f, h - f, { w: LW.thin, fill: '#f4f3f0' });
    if (/미서기|미닫이|슬라이|자동/.test(st)) return s + line(x + w / 2, y + f, x + w / 2, y + h, { w: LW.thin }) + rect(x + 2 * f, y + 2 * f, w / 2 - 3 * f, h - 4 * f, { w: LW.hair, fill: G }) + rect(x + w / 2 + f, y + 2 * f, w / 2 - 3 * f, h - 4 * f, { w: LW.hair, fill: G });
    if (/유리문/.test(st)) { const n = o.w >= 1500 ? 2 : 1, g = Math.max(0.25, 22 * k); for (let i = 0; i < n; i++) { const a = x + f + (w - 2 * f) * i / n, q = (w - 2 * f) / n, hz = n === 2 ? (i ? a + 1.6 * g + Math.min(1, q * .1) : a + q - 1.6 * g - Math.min(1, q * .1)) : flip ? a + q * .12 : a + q * .88; s += rect(a, y + f, q, h - f, { w: LW.thin, fill: G }) + line(hz, y + h * .42, hz, y + h * .68, { w: LW.main }); } return s; }
    const hx = flip ? x + w - f : x + f, px = flip ? x + f : x + w - f;
    s += rect(x + w * 0.36, y + h * 0.16, w * 0.28, h * 0.3, { w: LW.hair, fill: G }) + line(px, y + f, hx, y + h / 2, dash) + line(px, y + h, hx, y + h / 2, dash);
    return s + circle(px + (flip ? 1 : -1) * w * 0.09, y + h * 0.54, Math.max(0.3, 30 * k), { w: LW.thin, fill: '#fff' });
  }
  s += rect(x, y, w, h, { w: LW.main, fill: '#fff' }) + rect(x + f, y + f, w - 2 * f, h - 2 * f, { w: LW.thin, fill: G });
  const pane = (px, pw) => rect(px + f * 0.8, y + f * 1.8, pw - f * 1.6, h - f * 3.6, { w: LW.hair });
  const arrow = (cx, d) => { const a = Math.min(w * 0.08, 2.4), cy = y + h * 0.55; return line(cx - a, cy, cx + a, cy, { w: LW.hair }) + line(cx + d * a, cy, cx + d * (a - 0.8), cy - 0.5, { w: LW.hair }) + line(cx + d * a, cy, cx + d * (a - 0.8), cy + 0.5, { w: LW.hair }); };
  const ix = x + f, iw = w - 2 * f, iy = y + f, ih = h - 2 * f;
  if (/고정|픽스|FIX/i.test(st)) return s + pane(ix, iw) + text(x + w / 2, y + h / 2, 'FIX', { size: Math.min(2, w * 0.25), mid: true });
  if (/프로젝트|어닝|들창/.test(st)) return s + pane(ix, iw) + line(ix, iy + ih, ix + iw / 2, iy, dash) + line(ix + iw, iy + ih, ix + iw / 2, iy, dash);
  if (/여닫이|틸트|턴|시스템|케이스먼트/.test(st) && !/미서기|슬라이/.test(st)) { const hx = flip ? ix + iw : ix, px = flip ? ix : ix + iw;
    return s + pane(ix, iw) + line(px, iy, hx, iy + ih / 2, dash) + line(px, iy + ih, hx, iy + ih / 2, dash) + (/틸트/.test(st) ? line(ix, iy + ih, ix + iw / 2, iy, dash) + line(ix + iw, iy + ih, ix + iw / 2, iy, dash) : ''); }
  const n = o.w >= 3600 ? 4 : 2; // 미서기: 두 짝(3.6m 이상은 네 짝)
  for (let i = 0; i < n; i++) { const px = ix + iw * i / n; s += pane(px, iw / n) + (i ? line(px, iy, px, iy + ih, { w: LW.thin }) : '') + arrow(px + iw / n / 2, i < n / 2 ? 1 : -1); }
  return s;
}

/* ---------- 현관 계단(바닥이 땅보다 높으니 꼭 필요) ---------- */
/** 1층 외부 문마다 콘크리트 계단참+디딤단 상자. → [{x,y,w,h(평면),z}] */
export function entrySteps(project, d) {
  const f = d.floors[0], H = f?.z0 || 0, out = []; if (H < 120) return out;
  const n = Math.max(1, Math.ceil((H - 20) / 180)), top = H - 20, land = 1200; // 단높이 180 이하, 디딤 300, 문 앞 참 1200
  for (const w of f.walls.filter(w => w.ext)) for (const o of w.openings) { if (o.kind !== 'door') continue;
    const half = o.w / 2 + 300, c = w.dir === 'h' ? o.x : o.y, sg = w.face === 'S' || w.face === 'E' ? 1 : -1, f0 = w.at + sg * w.thick / 2;
    for (let i = 0; i < n; i++) { const D = land + i * 300, z = top * (n - i) / n, p = Math.min(f0, f0 + sg * D);
      out.push(w.dir === 'h' ? { x: c - half, y: p, w: 2 * half, h: D, z } : { x: p, y: c - half, w: D, h: 2 * half, z }); } }
  return out;
}

/* ---------- 본체: 한 방향에서 보이는 모든 면 ---------- */
/** clip=이 깊이보다 뒤(먼 쪽)에 있는 것만(단면도 배경용).
 *  T={X:u→종이x, Y:z→종이y, k}. 반환 {svg, tags} */
export function facade(project, d, side, T, { clip = Infinity } = {}) {
  const V = VIEWS[side], H = project.house, fin = { ...H.finishes, ext: skin(project) }, FA = isFrame(sysOf(project)) ? FASCIA : 430, // RC·조적은 슬래브 200+단열 220이 처마 끝에 보인다
    { X, Y, k } = T, items = [], P = (u, z) => [X(u), Y(z)];
  const add = (dep, svg, z = 0) => { if (dep <= clip && svg) items.push({ dep, z, svg }); };
  cutAt.set(d.mainRoof || d, clip);
  const tags = { wall: null, roof: null, base: null, eave: null }, main = d.mainRoof, last = d.floors.length - 1;
  const ids = openingTags(d).byId, holesOf = []; // 표식 자리 찾기용 창호 사각형
  d.floors.forEach((f, fi) => {
    if (!f.rooms.length) return;
    const t2 = (f.walls.find(w => w.ext)?.thick || 200) / 2, pitched = fi === last && main && main.type !== '평지붕';
    for (const e of edgesFacing(f.loops, side)) {
      const a = e.a - t2, b = e.b + t2, dep = e.dep + t2; if (dep > clip) continue;
      const zt = u => pitched ? main.zAt(...V.xy(u, dep)) : f.z1;
      const us = pitched ? breaks(V, main, a, b, [], dep) : [a, b], pts = [P(a, f.z0), ...us.map(u => P(u, zt(u))), P(b, f.z0)];
      const below = fi ? d.floors[fi - 1] : null; // 아래층 벽이 같은 면이 아니면 바닥선이 보인다
      let s = poly(pts, { fill: '#fff', stroke: 'none' }) + wallPattern(pts, fin.ext, k) + line(...pts[0], ...pts[1], { w: LW.main }) + line(...pts[pts.length - 1], ...pts[pts.length - 2], { w: LW.main });
      if (below) split(e.a, e.b, edgesFacing(below.loops, side).filter(q => q.dep === e.dep).flatMap(q => [q.a, q.b]), m => !edgesFacing(below.loops, side).some(q => q.dep === e.dep && m > q.a && m < q.b))
        .forEach(([p, q]) => { s += line(X(p - t2), Y(f.z0), X(q + t2), Y(f.z0), { w: LW.main }); });
      if (!pitched) s += line(X(a), Y(f.z1), X(b), Y(f.z1), { w: LW.hair, color: '#8a8a8a' });
      add(dep, s, 1);
      if (fi === 0) { // 땅 위로 드러난 기초
        const by = [P(a + 20, f.z0), P(b - 20, f.z0), P(b - 20, 0), P(a + 20, 0)];
        add(dep - 1, poly(by, { fill: '#ececea', w: LW.main }), 0); add(dep, line(X(a), Y(f.z0), X(b), Y(f.z0), { w: LW.main }), 2);
        if (!tags.base || dep > tags.base.dep) { const st = entrySteps(project, d).map(q => rectU(V, q)), t = [0.2, 0.35, 0.5, 0.65, 0.8].find(t => !st.some(q => { const u = a + (b - a) * t; return u > Math.min(...q) - 150 && u < Math.max(...q) + 150; })) ?? 0.1; tags.base = { dep, u: a + (b - a) * t, z: f.z0 / 2 }; }
      }
      if (!tags.wall || dep > tags.wall.dep || (dep === tags.wall.dep && b - a > tags.wall.b - tags.wall.a)) tags.wall = { dep, a, b, z0: f.z0, z1: f.z1 };
    }
    for (const w of f.walls) if (w.ext && w.face === side) for (const o of w.openings) {
      const u = V.u(o.x, o.y), u0 = Math.max(u - o.w / 2, -1e9), z = f.z0 + (o.sill || 0), dep = V.dep(w.x1, w.y1) + w.thick / 2;
      let s = openingFace(X(u0), Y(z + o.h), o.w * k, o.h * k, o, k, side === 'N' || side === 'E');
      if (o.kind === 'window') s += rect(X(u0 - 40), Y(z), (o.w + 80) * k, Math.max(0.5, 40 * k), { w: LW.thin, fill: '#fff' }); // 창턱 물끊기
      if (o.kind !== 'open') { const lab = `${ids[o.id] || ''} ${num(o.w)}×${num(o.h)}`.trim(), below = z - f.z0 > 380; s += text(X(u), below ? Y(z) + 2.9 : Y(z + o.h) - 0.8, lab, { size: 1.8, bg: true }); }
      add(dep, s, 3); holesOf.push([u0 - 300, u0 + o.w + 300, z - 400, z + o.h + 250]);
    }
  });
  for (const r of d.roofs) r.type === '평지붕' ? flatRoof(r) : slopeRoof(r);
  const U = bld(project, d); if (U.posts.length) { const z = d.floors[1].z0 - 350; // 필로티: 안쪽 그늘 → 보 → 기둥
    for (const e of edgesFacing(d.floors[1].loops, side)) for (const [a, b] of split(e.a, e.b, d.floors[0].rects.flatMap(q => rectU(V, q)), m => hit(U.piloti.rects, ...V.xy(m, e.dep - 50)))) add(e.dep - 1, rect(X(a), Y(z + 350), (b - a) * k, (BEAM + 350) * k, { w: LW.main, fill: '#ededea' }), 2);
    for (const c of U.posts) { const u = V.u(...c), dep = V.dep(...c) + POST / 2; add(dep, rect(X(u - POST / 2), Y(z), POST * k, z * k, { w: LW.main, fill: '#f6f6f3' }) + line(X(u - POST / 2 + 60), Y(z), X(u - POST / 2 + 60), Y(0), { w: LW.hair, color: '#8a8a8a' }), 3); } }
  for (const q of signsOf(project, d)) { if (q.w.face !== side) continue; const u = q.w.dir === 'h' ? V.u(q.c, q.w.at) : V.u(q.w.at, q.c), dep = V.dep(q.w.x1, q.w.y1) + q.w.thick / 2 + 100; add(dep, rect(X(u - q.len / 2), Y(q.z + q.h), q.len * k, q.h * k, { w: LW.main, fill: '#fff' }) + text(X(u), Y(q.z + q.h / 2), q.text, { size: Math.min(q.h * k * .55, 4.5), bold: true, mid: true }), 4); }
  for (const b of entrySteps(project, d)) { const [p, q] = rectU(V, b), u0 = Math.min(p, q), u1 = Math.max(p, q); add(rectDep(V, b)[1], rect(X(u0), Y(b.z), (u1 - u0) * k, b.z * k, { w: LW.thin, fill: '#f3f3f1' }), 4); }

  function flatRoof(r) { // 평지붕·테라스: 난간벽(파라펫) + 두겁
    const up = d.floors[r.level + 1]?.rects || [], ph = r.parapet || 600, t2 = (d.floors[r.level].walls.find(w => w.ext)?.thick || 200) / 2;
    const walk = d.floors[r.level + 1]?.walls.some(w => w.ext && w.openings.some(o => o.kind === 'door' || (o.kind === 'window' && (o.sill || 0) <= 200 && o.h >= 1900)) && hit(r.rects, ...outside(w)));
    for (const e of edgesFacing(outlineLoops(r.rects), side)) for (const [a, b] of split(e.a, e.b, up.flatMap(q => rectU(V, q)), m => !hit(up, ...V.xy(m, e.dep + 50)))) {
      const abut = u => hit(up, ...V.xy(u, e.dep - 50)), aIn = a > e.a || abut(a - 50), bIn = b < e.b || abut(b + 50), p = a - (aIn ? 0 : t2), q = b + (bIn ? 0 : t2), dep = e.dep + t2, // 윗층 벽에 붙는 끝은 내밀지 않는다
         pts = [P(p, r.z0), P(p, r.z0 + ph), P(q, r.z0 + ph), P(q, r.z0)];
      let s = poly(pts, { fill: '#fff', stroke: 'none' }) + wallPattern(pts, fin.ext, k) + (aIn ? '' : line(...pts[0], ...pts[1], { w: LW.main })) + (bIn ? '' : line(...pts[3], ...pts[2], { w: LW.main }));
      s += rect(X(p - 30), Y(r.z0 + ph), (q - p + 60) * k, 60 * k, { w: LW.main, fill: '#ddd' });
      if (walk) { s += line(X(p), Y(r.z0 + PARAPET_RAIL), X(q), Y(r.z0 + PARAPET_RAIL), { w: LW.main }); const n = Math.max(1, Math.round((q - p) / 1000)), m = Math.max(1, Math.round((q - p) / 100));
        for (let i = 0; i <= m; i++) s += line(X(p + (q - p) * i / m), Y(r.z0 + PARAPET_RAIL), X(p + (q - p) * i / m), Y(r.z0 + ph), { w: 0.07, color: '#777' });
        for (let i = 0; i <= n; i++) s += line(X(p + (q - p) * i / n), Y(r.z0 + PARAPET_RAIL), X(p + (q - p) * i / n), Y(r.z0 + ph), { w: LW.thin }); }
      add(dep, s, 2);
      if (r === main && (!tags.roof || dep > tags.roof.dep)) tags.roof = { dep, u: p + (q - p) * 0.75, z: r.z0 + ph / 2, flat: true };
    }
  }
  function slopeRoof(r) {
    const cd = V.dep(r.bbox.x + r.bbox.w / 2, r.bbox.y + r.bbox.h / 2), wallT = (d.floors[r.level].walls.find(w => w.ext)?.thick || 200) / 2;
    // u 자리에서 앞끝 dep0 부터 뒤로 지붕이 이어지는 끝 깊이
    const farEnd = (u, dep0) => { let c = dep0; for (let g = 0; g < 50; g++) { const q = r.cover.find(q => { const [p0, p1] = rectU(V, q), [d0, d1] = rectDep(V, q); return u >= Math.min(p0, p1) - 0.01 && u <= Math.max(p0, p1) + 0.01 && c - 1 > d0 && c - 1 < d1; }); if (!q) break; c = rectDep(V, q)[0]; } return c; };
    const high = (u, from, dep0) => { const e = farEnd(u, dep0), c = [from, e]; if (cd < from && cd > e) c.push(cd); return Math.max(...c.map(t => r.zAt(...V.xy(u, t)))); };
    const edges = edgesFacing(r.loops, side), multi = r.wings?.length > 1;
    if (multi) for (const f of roofGeom(r).facets) { // ㄱ·ㄷ자: 보는 쪽으로 기운 면을 조각마다 그린다. 골짜기·용마루는 조각의 진짜 모서리로 나온다
      if (V.dep(...f.g) >= 0) continue; const D = [V.dep(1, 0), V.dep(0, 1)], q = clip === Infinity ? f.poly : cutPoly(f.poly, ...D, clip); if (!q) continue;
      const Z = p => P(V.u(...p), r.zAt(...p) + ROOF_FIN), pts = q.map(Z), from = Math.max(...q.map(p => V.dep(...p))), us = q.map(p => V.u(...p)), w = Math.max(...us) - Math.min(...us);
      const vis = f.edges.map(([a, b]) => { const m = V.dep(...a), n = V.dep(...b), at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (m > clip && n > clip) return null; const t = (clip - m) / (n - m); return m > clip ? [at(t), b] : n > clip ? [a, at(t)] : [a, b]; }).filter(Boolean);
      items.push({ dep: from, z: 5, svg: poly(pts, { fill: '#f0f0ee', stroke: '#f0f0ee', w: 0.05 }) + roofPattern(pts, fin.roof, k) + vis.map(([a, b]) => line(...Z(a), ...Z(b), { w: LW.main })).join('') });
      if (!tags.roof || w > tags.roof.w) { const c = [0, 1].map(i => q.reduce((s, p) => s + p[i], 0) / q.length); tags.roof = { w, u: V.u(...c), z: r.zAt(...c) }; }
    }
    for (const e of edges) {
      const cuts = r.cover.flatMap(q => rectU(V, q)).filter(v => v > e.a && v < e.b), cut = e.dep > clip, from = cut ? clip : e.dep, us = breaks(V, r, e.a, e.b, multi ? [] : cuts, from);
      if (cut && farEnd((e.a + e.b) / 2, e.dep) >= clip && us.every(u => farEnd(u, e.dep) >= clip)) continue;
      const lo = us.map(u => r.zAt(...V.xy(u, from))), hi = us.map(u => high(u, from, e.dep));
      if (!multi && hi.some((h, i) => h - lo[i] > 5)) { // 보는 쪽으로 기운 지붕면
        const pts = [...us.map((u, i) => P(u, lo[i] + ROOF_FIN)), ...us.map((u, i) => P(u, hi[i] + ROOF_FIN)).reverse()];
        const svg = poly(pts, { fill: '#f0f0ee', stroke: 'none' }) + roofPattern(pts, fin.roof, k) + poly(pts, { w: LW.main });
        items.push({ dep: from, z: 5, svg });
        const i = Math.max(...hi.map((h, i) => h - lo[i])), j = hi.findIndex((h, n) => h - lo[n] === i), uu = us.length > 3 ? (e.a + e.b) / 2 : us[j] + (e.a + e.b) / 2 - us[j];
        if (!tags.roof || e.b - e.a > tags.roof.w) tags.roof = { w: e.b - e.a, u: uu + (e.b - e.a) * 0.12, z: r.zAt(...V.xy(uu, from)) + i / 2 };
      }
      if (cut) continue;
      const base = us.map(u => r.zAt(...V.xy(u, e.dep))), inn = us.map(u => r.zAt(...V.xy(u, e.dep - Math.max(0, r.overhang - wallT))));
      let s = '';
      if (inn.some((z, i) => z < base[i] - FA - 2)) s += poly([...us.map((u, i) => P(u, base[i] - FA)), ...us.map((u, i) => P(u, Math.min(inn[i], base[i] - FA))).reverse()], { fill: '#dcdcda', w: LW.thin }); // 위로 벌어진 처마 밑면
      const f = [...us.map((u, i) => P(u, base[i] + ROOF_FIN)), ...us.map((u, i) => P(u, base[i] - FA)).reverse()];
      s += poly(f, { fill: '#fff', w: LW.main }) + poly(us.map((u, i) => P(u, base[i] - 40)), { close: false, w: LW.hair });
      add(e.dep, s, 5);
      const flatEdge = Math.max(...base) - Math.min(...base) < 5;
      if (!tags.eave || e.dep > tags.eave.dep) tags.eave = { dep: e.dep, u: e.a + (e.b - e.a) * (flatEdge ? 0.08 : 0.22), z: 0 }, tags.eave.z = r.zAt(...V.xy(tags.eave.u, e.dep)) - FA / 2;
      if (!tags.roof) tags.roof = { w: 0, u: (e.a + e.b) / 2 + (e.b - e.a) * 0.2, z: 0 }, tags.roof.z = r.zAt(...V.xy(tags.roof.u, e.dep)) + ROOF_FIN;
    }
  }
  for (const q of liftShafts(d)) { // 지붕 위로 나온 승강로. 앞을 가리는 지붕보다 높은 몫만 그린다
    if (!q.out) continue; const m = [q.x + q.w / 2, q.y + q.h / 2], [d0, dep] = rectDep(V, q), [p, e] = rectU(V, q), u0 = Math.min(p, e) - 100, u1 = Math.max(p, e) + 100, um = (u0 + u1) / 2, over = (x, y) => Math.max(0, ...d.roofs.filter(r => r.cover.some(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)).map(r => r.type === '평지붕' ? r.z0 + (r.parapet || 600) : r.zAt(x, y) + ROOF_FIN)); void m; if (d0 > clip) continue;
    let lo = 0; for (let t = dep; t < dep + 20000 && t <= clip; t += 250) lo = Math.max(lo, over(...V.xy(um, t))); if (!lo) lo = q.roofZ; if (q.z1 - lo < 40) continue; const pts = [P(u0, lo), P(u0, q.z1), P(u1, q.z1), P(u1, lo)]; items.push({ dep: Math.min(clip, 1e8), z: 9, svg: poly(pts, { fill: '#fff', w: LW.main }) + wallPattern(pts, fin.ext, k) + rect(X(u0 - 40), Y(q.z1 + 50), (u1 - u0 + 80) * k, 50 * k, { fill: '#ddd', w: LW.main }) });
  }
  items.sort((a, b) => a.dep - b.dep || a.z - b.z);
  if (tags.wall) { const w = tags.wall, free = (u, z) => !holesOf.some(q => u > q[0] && u < q[1] && z > q[2] && z < q[3]); let best = null; // 창이 없는 자리
    for (const z of [0.55, 0.4, 0.25, 0.7]) for (let i = 1; i < 20 && !best; i++) { const u = w.a + (w.b - w.a) * i / 20, zz = w.z0 + (w.z1 - w.z0) * z; if (free(u, zz)) best = { u, z: zz }; }
    tags.wall = best || { u: w.a + 400, z: w.z0 + 300 }; }
  return { svg: items.map(i => i.svg).join(''), tags, count: items.length };
}
const outside = w => { const m = (w.a + w.b) / 2, s = w.face === 'S' || w.face === 'E' ? 60 : -60; return w.dir === 'h' ? [m, w.at + s] : [w.at + s, m]; };
// 단면도는 facade(뒤 배경)를 먼저 그린 뒤 같은 자리에서 breaks 를 부른다. 깊이를 안 넘기면 그때의 자르는 깊이를 쓴다
const cutAt = new WeakMap();
/** 지붕 높이가 꺾이는 u 자리 + 양 끝. dep=그 깊이에서(날개 지붕은 깊이마다 꺾이는 자리가 다르다) */
export function breaks(V, r, a, b, more = [], dep = cutAt.get(r)) {
  if (r.wings?.length > 1 && Number.isFinite(dep)) {
    const c = roofGeom(r).facets.flatMap(f => f.edges.flatMap(([p, q]) => { const m = V.dep(...p) - dep, n = V.dep(...q) - dep; return Math.abs(m) < 1 || Math.abs(n) < 1 ? [...(Math.abs(m) < 1 ? [V.u(...p)] : []), ...(Math.abs(n) < 1 ? [V.u(...q)] : [])] : m * n < 0 ? [V.u(...p) + (V.u(...q) - V.u(...p)) * m / (m - n)] : []; }));
    return [a, ...[...c, ...more].map(v => Math.round(v * 10) / 10).filter(v => v > a + 1 && v < b - 1).sort((x, y) => x - y).filter((v, i, L) => !i || v - L[i - 1] > 1), b];
  }
  const [p, q] = rectU(V, r.bbox), lo = Math.min(p, q), hi = Math.max(p, q), half = Math.min(r.bbox.w, r.bbox.h) / 2;
  const c = [(lo + hi) / 2, ...(r.type === '모임' ? [lo, hi, lo + half, hi - half] : []), ...more.flatMap(m => [m - 0.5, m + 0.5])];
  return [...new Set([a, ...c.filter(v => v > a && v < b), b])].sort((x, y) => x - y);
}

/* ---------- 높이 정보(입면·단면 공용) ---------- */
/** 그려지는 가장 높은 점(처마 끝이 더 높은 외쪽지붕 포함, 마감 두께 제외) */
export function topZ(d) {
  return Math.max(0, ...d.roofs.map(r => r.type === '평지붕' ? r.z0 + (r.parapet || 600) : r.type === '외쪽' ? r.z0 + r.rise + r.pitch * r.overhang : r.z0 + r.rise));
}
/** 지붕 위로 나온 승강로까지 넣은 꼭대기. 종이에 맞출 때 쓴다 */
export const towerTop = d => Math.max(topZ(d), ...liftShafts(d).filter(s => s.out).map(s => s.z1 + 50));
const sgn = v => (Math.abs(v) < 1 ? '±0' : (v > 0 ? '+' : '-') + num(Math.abs(v)));
export function levelsOf(d) {
  const L = [{ z: 0, label: 'G.L ±0' }, ...d.floors.filter(f => f.rooms.length).map((f, i) => ({ z: f.z0, label: `${f.name} 바닥 ${sgn(f.z0)}` }))], m = d.mainRoof;
  if (m) { L.push({ z: m.z0, label: `${m.type === '평지붕' ? '옥상 바닥' : '처마 기준'} ${sgn(m.z0)}` }); const t = topZ(d); if (t - m.z0 > 50) L.push({ z: t, label: `${m.type === '평지붕' ? '난간벽 위' : '최고 높이'} ${sgn(t)}` }); }
  const w = towerTop(d); if (w - topZ(d) > 80) L.push({ z: w, label: `승강기탑 위 ${sgn(w)}` });
  return L;
}
/** 오른쪽 레벨 표시 + 왼쪽 높이 치수. x0,x1=그림 양 끝 종이x */
export function heightMarks(d, T, x0, x1, { left = true, low = 0 } = {}) {
  const L = levelsOf(d), { Y, k } = T, xr = x1 + 6; let s = '', prev = 1e9;
  L.forEach(l => { const y = Y(l.z), far = prev - y < 3.6 ? 15 : 0; prev = y; s += line(x1 + 2, y, xr + 4 + far, y, { w: LW.hair, dash: 'center' }) + level(xr + 2 + far, y, l.label); });
  if (left) { const zs = [...(low ? [low] : []), ...L.map(l => l.z)].sort((a, b) => b - a), ys = zs.map(Y); s += dimChain('v', ys, x0 - 6, null, { k, from: x0 - 2 }) + dimV(Y(topZ(d)), Y(0), x0 - 13, num(topZ(d)), { from: x0 - 7 }); }
  return s;
}
/** 지반선 + 흙 */
export const ground = (x0, x1, y) => line(x0, y, x1, y, { w: 0.7 }) + hatch({ x: x0, y, w: x1 - x0, h: 2 }, 'earth', { color: '#666', w: 0.08 });
/** 평면도와 같은 축열 번호(X1·Y1)를 u 자리에 단다 */
export function axisBubbles(d, side, { X }, us, y) {
  const ax = axes(d), S = side === 'S' || side === 'N', sg = side === 'N' || side === 'E' ? -1 : 1; let last = -99;
  return (S ? ax.xs : ax.ys).map(a => ({ u: a.at * sg, label: a.label })).filter(a => us.some(u => Math.abs(u - a.u) < 1)).sort((a, b) => a.u - b.u)
    .map(a => { const x = X(a.u), dy = x - last < 5 ? 5 : 0; last = dy ? -99 : x; return line(x, y - 2.4, x, y + dy, { w: LW.hair }) + circle(x, y + dy, 2.3, { w: LW.thin, fill: '#fff' }) + text(x, y + dy, a.label, { size: 1.9, mid: true }); }).join('');
}
/** 번호 동그라미 */
export const tag = (x, y, n) => circle(x, y, 1.9, { fill: '#fff', w: LW.thin }) + text(x, y, n, { size: 2.3, mid: true, bold: true });

/* ---------- 도면 ---------- */
export function extent(d, side) { // 처마·계단 포함 u 범위
  const V = VIEWS[side], us = [...d.roofs.flatMap(r => r.cover), ...d.footprint.map(r => ({ x: r.x - 200, y: r.y - 200, w: r.w + 400, h: r.h + 400 }))].flatMap(r => rectU(V, r)); return [Math.min(...us), Math.max(...us)];
}
export function sheets(project, d) {
  if (!d.footprint.length) return [];
  const H = project.house, fin = H.finishes || {}, steps = entrySteps(project, d);
  const ext = side => { let [a, b] = extent(d, side); steps.forEach(q => { const [p, r] = rectU(VIEWS[side], q); a = Math.min(a, p, r); b = Math.max(b, p, r); }); return [a, b]; };
  const sides = ['S', 'N', 'W', 'E'], W = Math.max(...sides.map(s => { const [a, b] = ext(s); return b - a; })), top = towerTop(d) + 100;
  const LEFT = 20, RIGHT = 44, UNDER = 30, OVER = 5, list = [50, 60, 80, 100, 150, 200, 300];
  const n1 = pickScale(W, top, AREA.w - LEFT - RIGHT, AREA.h - UNDER - OVER - 8, list), nPair = pickScale(W, top, AREA.w - LEFT - RIGHT, AREA.h / 2 - UNDER - OVER - 0.5, list);
  const two = nPair <= Math.max(100, n1), n = two ? nPair : n1, k = C(n), pages = two ? [['S', 'N'], ['W', 'E']] : sides.map(s => [s]);
  const legend = [d.mainRoof?.type === '평지붕' ? '① 옥상 난간벽(파라펫)+금속 두겁' : `① 지붕: ${fin.roof || '미정'}`, `② 외벽: ${skin(project) || '미정'}${skin(project) !== fin.ext && fin.ext ? '(조적 기본)' : ''}`, `③ 기초 노출면: 콘크리트 면 정리`, d.mainRoof?.type === '평지붕' ? '' : '④ 처마 옆판·물받이: 금속 마감'].filter(Boolean);
  const notes = [
    '치수는 mm. 높이는 전부 집 앞 땅(G.L ±0)에서 잰 값. 땅이 기울었으면 가중평균 지표면으로 건축사가 다시 계산.',
    '정면=평면도의 아래쪽. 이름 뒤 방위는 배치도의 북쪽 표시를 반영한 실제 방향.',
    '창 크기는 벽에 뚫는 구멍(폭×높이). 창틀은 창호업체 실측 뒤 줄여서 주문.',
    '창의 점선이 모이는 꼭짓점이 경첩 쪽. 화살표는 옆으로 미는 창.',
    '처마 기준·최고 높이는 지붕 널(바탕면) 기준. 지붕 마감 두께 약 30, 용마루 덮개는 빠진 값.',
    '현관 계단은 바닥 높이에 맞춰 자동으로 넣은 제안(단높이 180 이하, 참 1,200). 평면·현장에 맞춰 조정.',
    ...(d.roofs.some(r => r.type === '평지붕') ? ['드나드는 옥상·테라스 난간은 1.2m 이상(건축법 시행령 제40조, 2026-12-30 확인).'] : []),
    '빗물 홈통, 가스계량기, 에어컨 배관, 환기 캡 위치는 설비도와 맞춰 표시할 것.',
    '외벽 무늬는 재료 구분용. 실제 줄눈 나누기는 시공도에서 결정.'
  ];
  return pages.map((pg, pi) => {
    let body = ''; const cell = pg.length === 2 ? AREA.h / 2 : AREA.h;
    pg.forEach((side, i) => {
      const [a, b] = ext(side), w = (b - a) * k, ox = AREA.x + LEFT + (AREA.w - LEFT - RIGHT - w) / 2, block = OVER + top * k + UNDER, gy = AREA.y + cell * i + (cell - block) / 2 + OVER + top * k;
      const T = { k, X: u => ox + (u - a) * k, Y: z => gy - z * k }, r = facade(project, d, side, T), V = VIEWS[side], t = r.tags;
      body += ground(ox - 5, ox + w + 5, gy) + r.svg + line(ox - 5, gy, ox + w + 5, gy, { w: 0.7 });
      body += heightMarks(d, T, ox, ox + w);
      [['roof', 1], ['wall', 2], ['base', 3], ...(d.mainRoof?.type === '평지붕' ? [] : [['eave', 4]])].forEach(([key, no]) => { if (t[key]) body += tag(T.X(t[key].u), T.Y(t[key].z), no); });
      // 아래 치수: 이 면의 벽 중심선 꺾임 + 전체
      const us = [...new Set(d.floors.flatMap(f => edgesFacing(f.loops, side).flatMap(e => [e.a, e.b])))].sort((p, q) => p - q), xs = us.map(T.X), y1 = gy + 7;
      if (us.length > 2) body += dimChain('h', xs, y1, null, { k, from: gy + 2 });
      body += dimH(xs[0], xs[xs.length - 1], us.length > 2 ? y1 + 5.5 : y1, num(us[us.length - 1] - us[0]), { from: us.length > 2 ? y1 : gy + 2 });
      body += axisBubbles(d, side, T, us, y1 + (us.length > 2 ? 5.5 : 0) + 4.4);
      const ty = y1 + 17; body += viewTitle(ox + w / 2, ty, `${V.name}(${realDir(project, side)}쪽)`, `1:${n}`) + scaleBar(AREA.x + 6, ty + 2, k);
      legend.forEach((l, j) => body += text(ox + w / 2 + 36 + (j % 2) * 52, ty - 0.6 + Math.floor(j / 2) * 3.8, l.slice(0, 30), { size: 2.2, anchor: 'start' }));
    });
    const title = pg.map(s => VIEWS[s].name).join('·');
    return sheet({ id: 'elev-' + pg.join('').toLowerCase(), no: `A-30${pi + 1}`, title, scale: `1:${n}`, project, body, notes });
  });
}
