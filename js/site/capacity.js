// 이 땅에 얼마나 지을 수 있나. 순수 함수(DOM 금지), 길이 mm, 넓이 ㎡.
// 계산은 "북쪽이 +u, 옆이 +v"인 좌표에서 한다. v마다 북쪽으로 뻗은 줄을 그어 집을 놓을 수 있는 구간만 남기고, 줄 넓이를 더하면 넓이가 된다.
import { polyArea, wallThickness, MAX_FLOORS } from '../core/model.js';
import { northVec, roadNeeds, effectiveSite, sunNeed, roadShare } from '../engine/sitegeo.js';
import { limits } from '../engine/rules.js';
import { parkingAt, useFacts, HOME_MAX } from '../engine/uses-rules.js';
import { isComplex, useOf } from '../data/uses.js';

export const PARAPET = 600; // 평지붕 난간벽(core/model.js와 같은 값)
export { MAX_FLOORS };
export const isSolar = zone => /전용주거|일반주거/.test(zone);
/** 용도지역 층수 제한. 국토계획법 시행령 별표가 4층 이하로 묶은 곳만. 나머지는 null(조례·지구단위계획 확인) */
export const floorCap = zone => /제1종일반주거|녹지지역|관리지역/.test(zone) ? 4 : null;
/** 이웃 경계에서 띄울 최소 거리: 민법 0.5m, 전용주거지역은 1m(조례 1~6m) */
export const minGap = zone => /전용주거/.test(zone) ? 1000 : 500;
/** 북쪽으로 dist 떨어진 자리에 올릴 수 있는 높이. sunNeed의 역함수 */
export const sunTop = dist => dist < sunNeed(1) ? 0 : dist < sunNeed(10001) ? 10000 : dist < 8500 ? 17000 : dist * 2;

/* ---------- 줄 긋기 ---------- */
function minus(list, a, b) { return b <= a ? list : list.flatMap(([p, q]) => b <= p || a >= q ? [[p, q]] : [[p, Math.min(q, a)], [Math.max(p, b), q]].filter(([x, y]) => y - x > .5)); }
/** 볼록 다각형을 v줄로 자른 구간 */
function cutConvex(P, v) {
  const us = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if ((a[1] - v) * (b[1] - v) <= 0 && a[1] !== b[1]) us.push(a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1])); });
  return us.length > 1 ? [Math.min(...us), Math.max(...us)] : null;
}
/** 땅을 북쪽 기준 좌표로 돌리고 변마다 띄울 거리를 붙인다. half=벽 두께 절반(넓이는 벽 중심선으로 세니까 더 물러난다) */
function frame(site, half, gap, share = 1, front = 0) {
  const n = northVec(site.north || 0), s = [-n[1], n[0]], to = p => [p[0] * n[0] + p[1] * n[1], p[0] * s[0] + p[1] * s[1]], back = (u, v) => [u * n[0] + v * s[0], u * n[1] + v * s[1]];
  const P = site.poly.map(to), needs = roadNeeds(site);
  const E = P.map((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = needs.find(q => q.edge === i), slant = Math.max(.2, Math.abs(b[1] - a[1]) / L), nm = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
    return { a, b, nm, r: (r ? r.retreat + front : gap) + half, road: r ? share * r.width / slant : 0, more: half / slant }; });
  return { P, E, back };
}
/** v줄에서 놓을 수 있는 구간들. need=북쪽으로 띄울 거리(0이면 안 따짐) */
function spans(F, v, need) {
  const xs = []; F.P.forEach((a, i) => { const b = F.P[(i + 1) % F.P.length]; if ((a[1] > v) !== (b[1] > v)) xs.push(a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1])); });
  xs.sort((p, q) => p - q); let list = []; for (let i = 0; i + 1 < xs.length; i += 2) list.push([xs[i], xs[i + 1]]);
  for (const e of F.E) {
    const m = [e.nm[0] * e.r, e.nm[1] * e.r], box = cutConvex([[e.a[0] + m[0], e.a[1] + m[1]], [e.b[0] + m[0], e.b[1] + m[1]], [e.b[0] - m[0], e.b[1] - m[1]], [e.a[0] - m[0], e.a[1] - m[1]]], v); if (box) list = minus(list, ...box);
    for (const c of [e.a, e.b]) { const k = e.r * e.r - (v - c[1]) ** 2; if (k > 0) list = minus(list, c[0] - Math.sqrt(k), c[0] + Math.sqrt(k)); }
    const far = need - e.road + e.more; if (need && far > 0 && (e.a[1] - v) * (e.b[1] - v) <= 0 && e.a[1] !== e.b[1]) { const u = e.a[0] + (e.b[0] - e.a[0]) * (v - e.a[1]) / (e.b[1] - e.a[1]); list = minus(list, u - far, u); }
  }
  return list;
}
/** 놓을 수 있는 자리 중 이어진 가장 큰 덩어리 → {area, strips:[{v0,v1,u0,u1}]} */
function region(F, need) {
  const vs = F.P.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), step = Math.max(1, (hi - lo) / 300), cuts = [lo, hi];
  F.E.forEach(e => [e.a, e.b].forEach(c => cuts.push(c[1], c[1] - e.r, c[1] + e.r, c[1] + e.nm[1] * e.r, c[1] - e.nm[1] * e.r))); // 모양이 꺾이는 곳은 줄 경계로 맞춰 오차를 없앤다
  const cs = cuts.filter(v => v >= lo && v <= hi).sort((a, b) => a - b), groups = []; let prev = [], end = null;
  for (let i = 0; i + 1 < cs.length; i++) { const w = cs[i + 1] - cs[i]; if (w < .01) continue; const k = Math.ceil(w / step);
    for (let j = 0; j < k; j++) {
      const v0 = cs[i] + w * j / k, v1 = cs[i] + w * (j + 1) / k, now = spans(F, (v0 + v1) / 2, need).map(([u0, u1]) => ({ v0, v1, u0, u1, g: null }));
      for (const t of now) { for (const q of end === null || Math.abs(end - v0) < 1 ? prev : []) if (Math.min(t.u1, q.u1) > Math.max(t.u0, q.u0)) { if (!t.g) t.g = q.g; else if (t.g !== q.g) { const old = q.g; old.forEach(z => { z.g = t.g; t.g.push(z); }); groups.splice(groups.indexOf(old), 1); } }
        if (!t.g) groups.push(t.g = []); t.g.push(t); }
      prev = now; end = v1; } }
  const area = g => g.reduce((s, t) => s + (t.u1 - t.u0) * (t.v1 - t.v0), 0) / 1e6, best = groups.map(g => ({ area: area(g), g })).sort((a, b) => b.area - a.area)[0];
  return { area: best?.area || 0, strips: (best?.g || []).map(({ v0, v1, u0, u1 }) => ({ v0, v1, u0, u1 })) };
}

/* ---------- 한도 ---------- */
/** gap=이웃 경계에서 띄울 거리(mm, 0이면 법 최소), fh=한 층 높이(mm, 0이면 지금 집 1층). d=derive(project) 를 주면 주차 대수와 종류 한도를 지금 평면의 집·가게 비율로 어림한다 */
export function capacity(project, { gap = 0, fh = 0, d = null } = {}) {
  const s = project.site, H = project.house, half = wallThickness(H.system, true, s.climate) / 2, L = limits(s), net = Math.max(0, effectiveSite(s)), solar = isSolar(s.zone);
  const useGap = Math.max(+gap || 0, minGap(s.zone)), floorH = fh || H.floors[0]?.height || 2900, legal = floorCap(s.zone), top = legal || MAX_FLOORS, joint = roadShare(project) < 1, F = frame(s, half, useGap, roadShare(project), joint ? 1000 : 0), seen = new Map();
  const at = need => { if (!seen.has(need)) seen.set(need, region(F, need)); return seen.get(need); }, open = at(0);
  const levels = Array.from({ length: top }, (_, i) => { const h = H.foundation.height + (i + 1) * floorH + PARAPET, need = solar ? sunNeed(h) : 0; return { n: i + 1, top: h, need, ...at(need) }; });
  const bcrCap = net * L.bcr / 100, farCap = net * L.far / 100, floor1 = Math.min(bcrCap, levels[0].area), sum = (n, flat) => levels.slice(0, n).reduce((a, l) => a + Math.min(floor1, flat ? open.area : l.area), 0);
  const maxGross = levels.map((_, i) => Math.min(farCap, sum(i + 1))), gross = maxGross[top - 1], floors = Math.max(1, maxGross.findIndex(g => g >= gross - .05) + 1);
  const why1 = bcrCap <= levels[0].area ? 'bcr' : open.area - levels[0].area > .05 && Math.min(bcrCap, open.area) - levels[0].area > .05 ? 'sun' : 'gap';
  const why = gross >= farCap - .05 ? 'far' : sum(top, true) - sum(top) > .05 ? 'sun' : legal ? 'floors' : 'app';
  const use = isComplex(project) ? { name: useOf(project).name, ...useCap(project, d, top, maxGross) } : null;
  return { use, cars: (g, n) => parkingAt(project, g, n, d), site: polyArea(s.poly) / 1e6, net, limits: L, solar, half, gap: useGap, fh: floorH, base: H.foundation.height, legal, top, levels, open, bcrCap, farCap, floor1, maxGross, gross, floors, why1, why, frame: F };
}
/** 종류별 최대: 집 층수·집 넓이 한도까지 친 층과 연면적 → {floors, gross, why} */
function useCap(project, d, top, maxGross) {
  const U = useOf(project), F = d ? useFacts(project, d) : null; if (!U.homes[1]) return { floors: top, gross: maxGross[top - 1], why: '가게만 있으면 집 한도는 안 따져. 땅 기준만 봐.' };
  const low = U.shops[0] || F?.piloti > .5 && !F.homeDown ? 1 : 0, floors = Math.min(top, HOME_MAX.floors + low), land = maxGross[floors - 1], part = F?.real && F.nh && F.ns ? F.homeArea / F.gross : low && U.shops[0] ? (floors - 1) / floors : 1, kind = HOME_MAX.area / (part || 1);
  return { floors, gross: Math.min(land, kind), why: `집이 있는 층은 ${HOME_MAX.floors}개까지, 집 넓이는 다 더해 ${HOME_MAX.area.toLocaleString('ko-KR')}㎡ 미만이야.${low ? ` 1층 ${U.shops[0] ? '가게' : '필로티 주차장'}는 층수에서 빼.`.replace('주차장는', '주차장은') : ''} ${land <= kind ? '이 땅에서는 땅 기준이 먼저 걸려.' : '이 땅에서는 집 넓이 한도가 먼저 걸려.'}` };
}
/** 층수 n, 연면적 want로 지으면 → 층별 바닥과 비율. 바닥은 위층까지 올라가는 자리부터 채운다 */
export function pick(cap, n, want) {
  n = Math.min(cap.top, Math.max(1, Math.round(n))); const max = cap.maxGross[n - 1], gross = Math.max(0, Math.min(max, want)), L = cap.levels.slice(0, n), sum = p => L.reduce((a, l) => a + Math.min(p, l.area), 0);
  let lo = 0, hi = cap.floor1; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (sum(m) < gross) lo = m; else hi = m; }
  const plates = L.map(l => Math.min(hi, l.area)), cars = cap.cars(gross, n);
  return { n, gross, max, plates, floor1: plates[0], bcr: cap.net ? plates[0] / cap.net * 100 : 0, far: cap.net ? gross / cap.net * 100 : 0, top: L[n - 1].top, cars, carArea: cars * 12.5 };
}
/** 한도를 막는 것 한 줄 */
export function reason(cap) {
  if (cap.levels[0].area < 1) return '띄우는 거리를 빼면 집 놓을 자리가 안 남아.';
  const a = { bcr: `건폐율 ${cap.limits.bcr}%`, sun: '북쪽 이웃 햇빛 거리', gap: '경계에서 띄우는 거리' }[cap.why1], b = { far: `용적률 ${cap.limits.far}%`, sun: '북쪽 이웃 햇빛 사선', floors: `층수 ${cap.legal}층`, app: `이 앱이 다루는 ${MAX_FLOORS}층` }[cap.why];
  const ends = t => { const c = t.replace(/%$/, '퍼센트').charCodeAt(t.replace(/%$/, '퍼센트').length - 1); return c >= 0xac00 && (c - 0xac00) % 28 ? '이' : '가'; };
  return `1층은 ${a}${ends(a)}, 연면적은 ${b}${ends(b)} 막고 있어.`;
}

/* ---------- 단면 ---------- */
/** 집 놓을 자리 한가운데를 남북으로 자른 모양. u는 북쪽으로 갈수록 크다. 값은 외벽 바깥면 기준 */
export function section(cap, picked, H = 0) {
  const g = cap.levels[0].strips; if (!g.length) return null;
  const A = g.reduce((s, t) => s + (t.u1 - t.u0) * (t.v1 - t.v0), 0), v = g.reduce((s, t) => s + (t.u1 - t.u0) * (t.v1 - t.v0) * (t.v0 + t.v1) / 2, 0) / A, F = cap.frame;
  const near = g.reduce((a, t) => Math.abs((t.v0 + t.v1) / 2 - v) < Math.abs((a.v0 + a.v1) / 2 - v) ? t : a), mid = (near.v0 + near.v1) / 2;
  const land = spans({ P: F.P, E: [] }, mid, 0).find(([a, b]) => a <= near.u0 && b >= near.u1), cut = l => spans(F, mid, l.need).filter(([a, b]) => b > near.u0 && a < near.u1).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0] || null;
  const north = F.E.find(e => (e.a[1] - mid) * (e.b[1] - mid) <= 0 && e.a[1] !== e.b[1] && Math.abs(e.a[0] + (e.b[0] - e.a[0]) * (mid - e.a[1]) / (e.b[1] - e.a[1]) - land[1]) < 1), road = north?.road || 0;
  const L = cap.levels.slice(0, picked.n).map(l => ({ area: l.area, c: cut(l) })), last = L.filter(l => l.c).pop(); if (!last) return null;
  // 바닥 넓이 → 남북 깊이. 층별 (넓이, 깊이) 점을 이어 어림한다
  const pts = [[0, 0], ...L.filter(l => l.c).map(l => [l.area, l.c[1] - last.c[0]]).reverse()], depth = p => { for (let i = 1; i < pts.length; i++) if (p <= pts[i][0] + 1e-6) { const [a0, d0] = pts[i - 1], [a1, d1] = pts[i]; return a1 - a0 < 1e-9 ? d1 : d0 + (d1 - d0) * (p - a0) / (a1 - a0); } return pts.at(-1)[1]; };
  const full = last.c[1] - last.c[0], south = picked.plates[0] >= last.area ? last.c[0] : last.c[1] - depth(picked.plates[0]);
  const boxes = picked.plates.map((p, i) => ({ u0: south - cap.half, u1: Math.min(L[i].c ? L[i].c[1] : last.c[1], south + Math.max(depth(p), Math.min(full, depth(p)))) + cap.half, z0: cap.base + i * cap.fh, z1: cap.base + (i + 1) * cap.fh }));
  // 지을 수 있는 높이 윤곽
  const lim = Math.max(H, cap.levels[0].top), env = [], u0 = near.u0 - cap.half, u1 = near.u1 + cap.half, stops = cap.solar ? [0, 1500, 5000, 8500].map(x => land[1] + road - x).filter(u => u > u0 && u < u1) : [];
  for (const u of [u0, ...stops.sort((a, b) => a - b), u1]) { const h = e => cap.solar ? Math.min(lim, sunTop(land[1] + road - u + e)) : lim; env.push([u, h(.5)]); if (stops.includes(u)) env.push([u, h(-.5)]); }
  if (cap.solar) for (let i = 1; i < env.length; i++) { const [a, ha] = env[i - 1], [b, hb] = env[i], u = land[1] + road - lim / 2; if (ha === lim && hb < lim && u > a && u < b && hb >= 17000) { env.splice(i, 0, [u, lim]); i++; } }
  return { land, road, boxes, env, lim };
}
/** 놓을 자리를 화면 좌표 사각형들로(평면 그림용). 외벽 바깥면까지 넓히지 않은 벽 중심선 기준 */
export const quads = (cap, r = cap.levels[0]) => r.strips.map(t => [cap.frame.back(t.u0, t.v0), cap.frame.back(t.u1, t.v0), cap.frame.back(t.u1, t.v1), cap.frame.back(t.u0, t.v1)]);
