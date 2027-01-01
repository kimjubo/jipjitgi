// 집이 여럿이거나 가게가 있는 건물의 구조 어림: 쓰임새별 사람·물건 무게, 필로티 기둥, 넓은 방 보. 단독주택은 여기를 지나지 않는다.
import { unionRects } from '../../core/model.js';
import { pilotiOf, unitsOf } from '../../core/units.js';
import { isComplex } from '../../data/uses.js';
import { LIVE, n, overlap, sum } from './base.js';
/** 바닥 사용하중 kN/㎡ (KDS 41 12 00 표). 집 2.0, 사무실 2.5, 가게 1층 5.0·2층 이상 4.0 은 표를 옮긴 자료로 대조. 공용 복도·계단 5.0 은 큰 쪽으로 잡은 값이라 원문 확인 필요 */
export const LIVE_USE = { home: 2.0, office: 2.5, shop1: 5.0, shop2: 4.0, core: 5.0 };
const loadOf = (r, fi) => r.type === 'shop' ? fi ? LIVE_USE.shop2 : LIVE_USE.shop1 : r.type === 'office' ? LIVE_USE.office : r.type === 'core' ? LIVE_USE.core : LIVE_USE.home;
/** 그 방 천장(=윗층 바닥)이 받는 사용하중: 위에 걸친 방 중 가장 무거운 쓰임 */
export function liveAbove(p, d) {
  if (!isComplex(p)) return () => LIVE.floor;
  return (i, r) => Math.max(LIVE.floor, ...(d.floors[i + 1]?.rooms || []).filter(q => overlap(r, q) > 1e5).map(q => loadOf(q, i + 1)));
}
/** 세대 사이 벽(양쪽이 서로 다른 집·가게·공용인 안벽)인가 → (벽, 층번호)=>참. 단독주택이면 늘 거짓. 물량표는 이 벽을 200mm 콘크리트로 센다 */
export function partyWall(p, d) {
  if (!isComplex(p)) return () => false; const own = new Map(unitsOf(d).flatMap(u => u.rooms.map(r => [r.f.index + ':' + r.id, u.id])));
  return (w, i) => !w.ext && own.get(i + ':' + w.rooms[0]) !== own.get(i + ':' + w.rooms[1]);
}
/** 바닥 전체 사용하중 합 kN */
export const liveTotal = (p, d) => isComplex(p) ? sum(d.floors, f => sum(f.rooms, r => r.area * loadOf(r, f.index))) : sum(d.floors, x => x.area) * LIVE.floor;

/** 판 하나로 못 덮는 넓은 방(철근콘크리트)을 보로 나눈다. spans 를 그 자리에서 고치고 보 목록을 돌려준다 */
export function splitByBeams(list) {
  const out = []; for (const s of list) { if (s.fits || !s.k0 || s.span > 9000) continue; const long = Math.max(s.room.w, s.room.h), lim = s.max, k = Math.ceil(long / lim) - 1, L = s.span; if (k < 1) continue;
    const h = Math.max(400, Math.ceil(L / 12 / 50) * 50), panel = long / (k + 1), b = { n: k, h, w: 300, L, panel, vol: k * L / 1000 * .3 * (h - s.t) / 1000, floorName: s.floorName, name: s.room.name, kind: s.kind };
    Object.assign(s, { beam: b, fits: true, ok: true, ratio: panel / lim, calc: [`방이 넓어서 보 ${k}줄(폭 300×높이 ${h} 어림, 길이의 12분의 1)로 판을 ${n(panel / 1000, 2)}m씩 나눈다고 봤어`, ...s.calc] }); out.push(b); }
  return out;
}

/** 필로티 기둥: 기둥마다 받는 넓이를 25cm 눈금으로 나눠 세고, 축력으로 크기를 어림한다. 지진 휨 몫으로 힘의 절반만 쓴다 */
export function pilotiMembers(p, d, lp) {
  if (!isComplex(p)) return null; const P = pilotiOf(d, unionRects); if (P.area < .5) return null; const lo = d.floors[0].rects, trib = P.posts.map(() => 0), S = 250;
  const wallGap = (x, y) => Math.min(...lo.map(r => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)))); let lost = 0;
  for (const r of P.rects) for (let x = r.x + S / 2; x < r.x + r.w; x += S) for (let y = r.y + S / 2; y < r.y + r.h; y += S) { let best = wallGap(x, y), at = -1; P.posts.forEach(([a, b], i) => { const g = Math.hypot(a - x, b - y); if (g < best) { best = g; at = i; } }); at < 0 ? lost += S * S / 1e6 : trib[at] += S * S / 1e6; }
  const up = d.floors.slice(1), W = lp.W, wall = sum(up, f => sum(f.walls, w => w.len * f.height / 1e6 * (w.ext ? W.ext : W.int))) / (sum(up, f => f.area) || 1); // 윗층 벽 무게를 바닥 1㎡로 고르게
  const D = up.length * (W.floor + wall) + W.roof, L = up.length * LIVE_USE.home + 1, q = 1.2 * D + 1.6 * L, worst = Math.max(1, ...trib), Pu = worst * q, cap = .65 * .8 * (.85 * 24 * .985 + 400 * .015) * .5; // MPa. 콘크리트 24, 철근비 1.5%, 절반만 사용
  const size = Math.max(500, Math.ceil(Math.sqrt(Pu * 1000 / cap) / 50) * 50), service = worst * (D + L), foot = Math.max(1500, Math.ceil(Math.sqrt(service / Math.max(150, lp.soil || 0)) * 10) * 100);
  return { ...P, trib, worst, Pu, service, size, foot, gap: 6500, lost, calc: [`기둥 ${P.posts.length}개가 윗층 ${up.length}개 층을 받침. 가장 무거운 기둥이 맡는 넓이 ${n(worst)}㎡`, `1㎡ 무게 = 1.2×고정 ${n(D)} + 1.6×사람·가구 ${n(L)} = ${n(q)} kN`, `기둥에 걸리는 힘 ${n(Pu, 0)}kN(약 ${n(Pu / 9.81, 0)}톤)`, `콘크리트 24MPa, 철근 1.5% 기둥의 힘 중 절반만 쓴다고 보고(나머지는 지진 휨 몫) ${size}×${size}mm 어림`, `기둥 밑 기초는 지내력 150 kN/㎡ 이상으로 보고 한 변 ${n(foot / 1000)}m 어림`, '지진 때 휘는 힘, 뚫림(펀칭), 비틀림은 계산하지 않았어'] };
}
/** 1층이 윗층보다 약한가(약한 층). 방향마다 막힌 벽 길이 비율 */
export const softStory = lat => ['x', 'y'].map(dir => { const a = lat.dirs.filter(v => v.dir === dir), r = a.length > 1 && a[1].eff ? a[0].eff / a[1].eff : 1; return { dir, low: a[0]?.eff || 0, up: a[1]?.eff || 0, ratio: r }; });
