// 대지와 집 사이 거리 계산. 순수 함수, 단위 mm. x=동, y=남(화면 아래). rules.js와 땅 화면이 같이 쓴다.
import { polyArea, bboxOf, wallThickness } from '../core/model.js';
import { useId } from '../data/uses.js';

const rad = a => a * Math.PI / 180;
/** 진북 방향 단위벡터. north=화면 위쪽에서 시계방향으로 잰 각도 */
export const northVec = deg => [Math.sin(rad(deg)), -Math.cos(rad(deg))];
export const ptSeg = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  const q = [a[0] + dx * t, a[1] + dy * t];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q };
};
export const pointIn = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export const segHit = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
export const selfCrossing = P => P.some((a, i) => P.some((c, j) => j > i + 1 && !(i === 0 && j === P.length - 1) && segHit(a, P[i + 1], c, P[(j + 1) % P.length])));
const corners = r => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
const growRect = (r, g) => ({ x: r.x - g, y: r.y - g, w: r.w + 2 * g, h: r.h + 2 * g });
const shift = (r, p) => ({ ...r, x: r.x + p.x, y: r.y + p.y });
/** 볼록 다각형이 대지 안에 완전히 들어가나 */
export const convexInside = (cs, poly) => cs.every(c => pointIn(c, poly) || poly.some((a, i) => ptSeg(c, a, poly[(i + 1) % poly.length]).d < 1))
  && !cs.some((a, i) => poly.some((c, j) => segHit(a, cs[(i + 1) % cs.length], c, poly[(j + 1) % poly.length])));
/** 직사각형들에서 선분까지 가장 가까운 두 점 */
function rectsToSeg(rects, a, b) {
  let best = { d: Infinity, p: a, q: b };
  for (const r of rects) {
    const cs = corners(r);
    cs.forEach((c, i) => {
      const e = cs[(i + 1) % 4], s = ptSeg(c, a, b); if (s.d < best.d) best = { d: s.d, p: c, q: s.q };
      for (const v of [a, b]) { const t = ptSeg(v, c, e); if (t.d < best.d) best = { d: t.d, p: t.q, q: v }; }
      if (segHit(c, e, a, b)) best = { d: 0, p: c, q: c };
    });
  }
  return best;
}
/** 외벽 바깥면·처마 끝의 대지 좌표 직사각형. 벽 두께는 중심선 양쪽으로 반씩 본다 */
export function houseRects(project, d, pos = project.house.pos) {
  const half = wallThickness(project.house.system, true, project.site.climate) / 2;
  const walls = d.footprint.map(r => shift(growRect(r, half), pos));
  const eaves = walls.concat(d.roofs.flatMap(r => r.cover.map(c => shift(c, pos))));
  return { walls, eaves, half };
}
/** 변마다 외벽·처마까지 실제 거리(선분 기준) */
export function edgeGaps(project, d, pos) {
  const P = project.site.poly, { walls, eaves } = houseRects(project, d, pos);
  return P.map((a, i) => { const b = P[(i + 1) % P.length]; return { index: i, wall: rectsToSeg(walls, a, b), eave: rectsToSeg(eaves, a, b) }; });
}
export const houseInside = (project, d, pos, part = 'eaves') => houseRects(project, d, pos)[part].every(r => convexInside(corners(r), project.site.poly));

/** 정북 일조에 필요한 거리(mm). 2026-11-12 시행 기준: 10m 이하 1.5m, 10m 초과 17m 이하 5m, 그 위는 높이의 절반 */
export const sunNeed = h => h <= 10000 ? 1500 : h <= 17000 ? 5000 : h / 2;
/** 북쪽에 도로가 있을 때 더 쳐주는 도로 폭 몫. 공동주택(빌라)은 도로 중심선까지만(건축법 시행령 제86조제6항) */
export const roadShare = project => /villa$/.test(useId(project)) ? .5 : 1;
/** 지붕 곳곳에서 정북으로 선을 쏴 여유가 가장 적은 곳을 찾는다. 북쪽이 도로면 도로 건너편 경계까지 잰다(공동주택은 도로 가운데까지) */
export function sunCheck(project, d, pos = project.house.pos) {
  const P = project.site.poly, n = northVec(project.site.north || 0), half = wallThickness(project.house.system, true, project.site.climate) / 2, share = roadShare(project);
  let worst = null;
  for (const roof of d.roofs) for (const r0 of roof.cover) {
    const r = roof.overhang ? r0 : growRect(r0, half), nx = Math.max(2, Math.ceil(r.w / 1000)), ny = Math.max(2, Math.ceil(r.h / 500));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const lx = r.x + r.w * i / nx, ly = r.y + r.h * j / ny, h = roof.zAt(lx, ly) + (roof.parapet || 250); // 250=지붕 두께 어림값
      const p = [lx + pos.x, ly + pos.y]; let dist = Infinity, edge = -1;
      P.forEach((a, k) => {
        const b = P[(k + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], den = n[0] * ey - n[1] * ex; if (Math.abs(den) < 1e-9) return;
        const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den, u = ((a[0] - p[0]) * n[1] - (a[1] - p[1]) * n[0]) / den;
        if (u < -1e-9 || u > 1 + 1e-9 || t < -1e-6) return;
        const road = project.site.roads.find(o => o.edge === k), len = Math.hypot(ex, ey), extra = road ? share * road.width / Math.max(.2, Math.abs(den) / len) : 0;
        if (t + extra < dist) { dist = t + extra; edge = k; }
      });
      if (edge < 0) continue;
      const need = sunNeed(h), margin = dist - need;
      if (!worst || margin < worst.margin) worst = { margin, dist, need, h, p, edge };
    }
  }
  return worst;
}

export const URBAN = /주거|상업|공업|녹지/;
/** 도시지역·지구단위계획구역 밖의 면 지역이면 건축법 44~47조(접도·건축선)를 적용하지 않는다 */
export const roadExempt = s => s.admin === '면' && !URBAN.test(s.zone) && s.district !== '지구단위계획구역';
/** 도로마다 필요한 폭과 물러날 거리. deadEnd=막다른 도로 길이(mm), 0이면 통과도로 */
export function roadNeeds(site) {
  const free = roadExempt(site), wide = !URBAN.test(site.zone) && site.eupmyeon ? 4000 : 6000;
  return site.roads.filter(r => site.poly[r.edge]).map(r => {
    const de = r.deadEnd || 0, need = de ? (de < 10000 ? 2000 : de < 35000 ? 3000 : wide) : 4000;
    const a = site.poly[r.edge], b = site.poly[(r.edge + 1) % site.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // 내 쪽만 물러나는 거리 = 도로 중심선에서 필요한 폭의 절반. 건너편이 하천·절벽이면 더 커진다
    return { ...r, need, len, exempt: free, retreat: free || r.width >= need ? 0 : (need - r.width) / 2 };
  });
}
/** 건축선 후퇴를 뺀 대지면적(㎡, 변 길이×후퇴폭 어림) */
export const effectiveSite = site => polyArea(site.poly) / 1e6 - roadNeeds(site).reduce((s, r) => s + r.retreat * r.len, 0) / 1e6;

/** 도로에 붙여 주차칸을 놓아본다. 직각 2.5×5m 먼저, 안 되면 평행 2×6m */
export function parkingSpots(project, d, count, pos) {
  const site = project.site, P = site.poly, walls = houseRects(project, d, pos).walls, out = [];
  const orient = Math.sign(P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) || 1;
  const hits = (A, B) => { // 볼록 다각형 겹침(분리축)
    for (const poly of [A, B]) for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], ax = [b[1] - a[1], a[0] - b[0]], pr = q => q[0] * ax[0] + q[1] * ax[1];
      const x = A.map(pr), y = B.map(pr); if (Math.max(...x) <= Math.min(...y) + 1 || Math.max(...y) <= Math.min(...x) + 1) return false;
    } return true; };
  for (const [w, dep] of [[2500, 5000], [6000, 2000]]) for (const r of roadNeeds(site)) {
    const a = P[r.edge], b = P[(r.edge + 1) % P.length], u = [(b[0] - a[0]) / r.len, (b[1] - a[1]) / r.len], v = [-u[1] * orient, u[0] * orient];
    for (let s = 0; s + w <= r.len && out.length < count; s += 250) {
      const at = (p, q) => [a[0] + u[0] * p + v[0] * q, a[1] + u[1] * p + v[1] * q], t = r.retreat;
      const box = [at(s, t), at(s + w, t), at(s + w, t + dep), at(s, t + dep)];
      if (convexInside(box, P) && !walls.some(k => hits(box, corners(k))) && !out.some(k => hits(box, k))) { out.push(box); s += w - 250; }
    }
  }
  return out;
}

/** 법정 거리를 지키면서 남쪽 마당이 가장 넓은 자리. 못 찾으면 null */
export function autoPlace(project, d, { sun = false, cars = 0 } = {}) {
  if (!d.footprint.length) return null;
  const P = project.site.poly, hb = bboxOf(d.footprint), n = northVec(project.site.north || 0), roads = roadNeeds(project.site), step = 500;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), found = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys) - hb.h; y += step) for (let x = Math.min(...xs); x <= Math.max(...xs) - hb.w; x += step) {
    const pos = { x: Math.round(x - hb.x), y: Math.round(y - hb.y) };
    if (!houseInside(project, d, pos)) continue;
    const ok = edgeGaps(project, d, pos).every(g => { const rt = roads.find(r => r.edge === g.index)?.retreat || 0; return g.wall.d >= 1000 + rt && g.eave.d >= 500 + rt; });
    if (!ok) continue;
    const c = [pos.x + hb.x + hb.w / 2, pos.y + hb.y + hb.h / 2], bc = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    found.push({ pos, score: (c[0] - bc[0]) * n[0] + (c[1] - bc[1]) * n[1] - .3 * Math.abs((c[0] - bc[0]) * n[1] - (c[1] - bc[1]) * n[0]) });
  }
  found.sort((a, b) => b.score - a.score);
  const sunny = found.filter(f => !sun || (sunCheck(project, d, f.pos)?.margin ?? 0) >= 0);
  return (sunny.find(f => !cars || parkingSpots(project, d, cars, f.pos).length >= cars) || sunny[0] || null)?.pos || null;
}
