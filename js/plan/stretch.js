// 평면을 목표 넓이로 늘리고 줄이기. 순수 함수(DOM 없음). 방 이웃 관계는 그대로 두고 벽 줄의 간격만 바꾼다. 단위 mm.
import { wallsOf, wallThickness, unionRects, ROOM_TYPES } from '../core/model.js';
import { lightGroups } from '../engine/rules.js';
import { clone, snap, clamp } from './geom.js';

/** 방 종류별: 얼마나 잘 늘어나나(0=그대로), 짧은 쪽 안치수 하한. 하한은 평면 점검(advice.js)과 같은 값 */
const EASE = { stairs: 0, lift: 0, bath: .25, entry: .35, utility: .35, boiler: .2, hall: .3, dress: .6, storage: .6, kitchen: .8, core: .2 };
export const MIN_SHORT = { bed: 2400, master: 3000, study: 2400, living: 2700, bath: 1300, entry: 1200, hall: 900, kitchen: 1800, utility: 1200, dress: 1000, storage: 1000, stairs: 9e9, lift: 9e9, core: 1300, shop: 2700, office: 2400 };
/** 안치수 넓이 하한 ㎡ */
const MIN_AREA = { bed: 7, master: 11, study: 6.5, bath: 2.4, entry: 1.8 };
const uniq = a => [...new Set(a)].sort((p, q) => p - q);
export const grossOf = floors => floors.reduce((s, f) => s + unionRects(f.rooms.filter(r => !ROOM_TYPES[r.type]?.noArea)).reduce((x, r) => x + r.w * r.h, 0), 0) / 1e6;

/** 벽 위 문·창에 필요한 최소 길이. 문은 그대로, 창과 튼 벽은 줄어들 수 있다 */
const least = o => o.kind === 'door' ? o.w : o.kind === 'open' ? Math.min(o.w, 900) : Math.min(o.w, o.w > 900 ? 900 : o.w);
const EDGE = 200, BETWEEN = 150;

/** 한 축의 벽 줄 L, 하한 need, 칸마다 폭 g 와 늘어나는 정도 e */
function linesOf(floors, axis, sys, climate) {
  const X = axis === 'x', at = r => X ? r.x : r.y, len = r => X ? r.w : r.h, cross = r => X ? r.h : r.w, rooms = floors.flatMap(f => f.rooms), L = uniq(rooms.flatMap(r => [at(r), at(r) + len(r)])), th = wallThickness(sys, true, climate) / 2 + wallThickness(sys, false) / 2;
  const need = [], grow = r => sys !== '목구조' && ['bed', 'master', 'bath', 'entry', 'kitchen'].includes(r.type) ? 1.2 : 1; // need=[시작 줄, 끝 줄, 최소 거리]. 견본은 목구조 벽 두께로 그려서, 벽이 두꺼운 구조면 방을 조금 키울 수 있게 한다
  for (const r of rooms) { const a = len(r) - th, b = cross(r) - th, want = MIN_AREA[r.type], k = want ? Math.min(grow(r), Math.sqrt(want * 1.03e6 / (a * b))) : 0, long = r.type === 'kitchen' && a >= b ? 2700 : 0; need.push([at(r), at(r) + len(r), Math.min(len(r) * grow(r), Math.max(MIN_SHORT[r.type] || 1500, a * k, long) + th)]); }
  for (const f of floors) for (const w of wallsOf(f, sys)) { if ((w.dir === 'h') !== X) continue; const os = f.openings.filter(o => o.dir === w.dir && Math.abs((X ? o.y : o.x) - w.at) < 60 && (X ? o.x : o.y) > w.a && (X ? o.x : o.y) < w.b); if (os.length) need.push([w.a, w.b, Math.min(w.len, os.reduce((s, o) => s + least(o), 0) + 2 * EDGE + (os.length - 1) * BETWEEN)]); }
  const gaps = L.map((v, i) => { if (!i) return null; const g = v - L[i - 1], m = (v + L[i - 1]) / 2, on = rooms.filter(r => at(r) < m && at(r) + len(r) > m), all = on.reduce((s, r) => s + cross(r), 0);
    return { g, e: !on.length ? 1 : on.some(r => r.type === 'stairs' || r.type === 'lift') ? 0 : on.reduce((s, r) => s + (EASE[r.type] ?? 1) * cross(r), 0) / all }; });
  return { L, need, gaps };
}
/** 한 축의 벽 줄 → 새 자리(Map). t=늘이는 정도, axis 'x'|'y' */
const memo = new WeakMap(); // 이분 탐색이 같은 층을 20번쯤 다시 보니 벽 줄과 하한은 한 번만 구한다
function lineMap(floors, axis, t, sys, climate) {
  const key = axis + sys + climate, had = memo.get(floors) || memo.set(floors, {}).get(floors), { L, need, gaps } = had[key] ||= linesOf(floors, axis, sys, climate);
  const out = new Map([[L[0], L[0]]]); let carry = 0;
  for (let i = 1; i < L.length; i++) {
    const { g, e } = gaps[i], want = Math.max(100, g * (1 + t * e)) + carry;
    let v = out.get(L[i - 1]) + Math.max(100, snap(want)); for (const [a, b, n] of need) if (b === L[i]) v = Math.max(v, Math.ceil((out.get(a) + n) / 100 - 1e-6) * 100);
    carry = clamp(want - (v - out.get(L[i - 1])), -300, 300); out.set(L[i], v);
  }
  return out;
}
/** 벽 하나의 문·창을 새 벽 길이에 맞춰 다시 놓는다 */
function refitWall(w, os, a, len, at) {
  const h = w.dir === 'h', c = o => h ? o.x : o.y, n = os.length; os.sort((p, q) => c(p) - c(q));
  const gaps = [c(os[0]) - os[0].w / 2 - w.a]; os.forEach((o, i) => gaps.push((i < n - 1 ? c(os[i + 1]) - os[i + 1].w / 2 : w.b) - c(o) - o.w / 2));
  const low = gaps.map((g, i) => Math.min(g, i && i < n ? BETWEEN : EDGE)), k = len / w.len, W = os.map(o => o.kind === 'door' || o.w <= 900 && o.kind === 'window' ? o.w : o.kind === 'open' ? Math.max(least(o), Math.min(o.w + len - w.len, k > 1 ? o.w * k : o.w)) : clamp(snap(o.w * k), least(o), 4200));
  const minGap = low.reduce((s, v) => s + v, 0); let over = W.reduce((s, v) => s + v, 0) + minGap - len;
  for (const i of W.map((_, j) => j).sort((p, q) => W[q] - W[p])) { if (over <= 0) break; const cut = Math.min(over, W[i] - least(os[i])); W[i] -= cut; over -= cut; }
  // 남는 길이 나누기: 모서리에 붙어 있던 문(40cm 안)은 붙은 채로 두고 나머지 틈이 늘고 준다
  const free = len - W.reduce((s, v) => s + v, 0) - minGap, base = gaps.map((g, i) => Math.max(0, g - low[i])), fixed = gaps.map(g => g <= 400), loose = base.reduce((s, b, i) => s + (fixed[i] ? 0 : b), 0), stuck = base.reduce((s, b, i) => s + (fixed[i] ? b : 0), 0);
  const room = Math.max(0, free), keep = loose > 0 ? Math.min(1, room / (stuck || 1)) : 0, total = stuck + loose;
  const G = low.map((v, i) => v + (loose > 0 ? fixed[i] ? base[i] * keep : base[i] / loose * Math.max(0, room - stuck * keep) : total > 0 ? base[i] / total * room : room / low.length));
  let p = a; os.forEach((o, i) => { p += G[i]; o.w = Math.round(W[i]); const v = Math.round((p + W[i] / 2) / 5) * 5; if (h) { o.x = v; o.y = at; } else { o.y = v; o.x = at; } p += W[i]; });
}
/** t 만큼 늘인 층들. ax, ay = 가로·세로에 힘을 나누는 비율 */
const wallMemo = new WeakMap(), wallsFor = (f, sys) => { const m = wallMemo.get(f) || wallMemo.set(f, {}).get(f); return m[sys] ||= wallsOf(f, sys); };
export function warp(floors, t, ax, ay, sys, climate) {
  const mx = lineMap(floors, 'x', t * ax, sys, climate), my = lineMap(floors, 'y', t * ay, sys, climate), out = clone(floors);
  out.forEach((f, i) => {
    for (const w of wallsFor(floors[i], sys)) { const h = w.dir === 'h', os = f.openings.filter(o => o.dir === w.dir && !o.done && Math.abs((h ? o.y : o.x) - w.at) < 60 && (h ? o.x : o.y) > w.a && (h ? o.x : o.y) < w.b); if (!os.length) continue;
      const M = h ? mx : my, a = M.get(w.a); refitWall(w, os, a, M.get(w.b) - a, (h ? my : mx).get(w.at)); os.forEach(o => { o.done = 1; }); }
    f.openings.forEach(o => { delete o.done; });
    for (const r of f.rooms) { const x = mx.get(r.x), y = my.get(r.y); Object.assign(r, { w: mx.get(r.x + r.w) - x, h: my.get(r.y + r.h) - y, x, y }); }
  });
  return out;
}
/** 연면적 target(㎡)에 가장 가깝게. → {floors, area} */
export function stretchTo(floors, target, { ax = 1, ay = 1, system = '목구조', climate } = {}) {
  let lo = -.7, hi = 1.2, best = null;
  for (let i = 0; i < 18; i++) { const t = i ? (lo + hi) / 2 : 0, fl = warp(floors, t, ax, ay, system, climate), area = grossOf(fl); if (!best || Math.abs(area - target) < Math.abs(best.area - target)) best = { floors: fl, area }; if (Math.abs(area - target) < target * .004) break; if (area < target) lo = t; else hi = t; }
  return best;
}
/** 바닥 1/10(여유 있게 0.125)이 안 되는 방의 창을 벽이 되는 만큼 넓힌다 */
export function widenWindows(floors, system, climate) {
  for (const f of floors) for (let n = 0; n < 60; n++) {
    const walls = wallsOf(f, system, climate); for (const w of walls) w.openings = f.openings.filter(o => o.dir === w.dir && Math.abs((w.dir === 'h' ? o.y : o.x) - w.at) < 1 && (w.dir === 'h' ? o.x : o.y) > w.a && (w.dir === 'h' ? o.x : o.y) < w.b);
    let hit = false; const F = { rooms: f.rooms.map(r => ({ ...r, area: r.w * r.h / 1e6 })), walls };
    // 튼 방 묶음과, 방 하나하나 둘 다 본다(견본 검사와 같은 잣대)
    const solo = F.rooms.filter(r => ['living', 'bed', 'master', 'study'].includes(r.type)).map(r => ({ ids: [r.id], area: r.area, ...sumGlass(walls, [r.id]) }));
    for (const g of [...lightGroups(F), ...solo]) { if (g.glass >= g.area * .125 && g.vent >= g.area * .055) continue;
      for (const w of walls.filter(w => w.ext && w.rooms.some(id => g.ids.includes(id))).sort((a, b) => (b.face === 'S') - (a.face === 'S') || b.len - a.len)) { const o = w.openings.filter(o => o.kind === 'window').sort((a, b) => b.w * b.h - a.w * a.h)[0]; if (!o) continue;
        const h = w.dir === 'h', c = h ? o.x : o.y, near = w.openings.filter(q => q !== o).map(q => [(h ? q.x : q.y) - q.w / 2, (h ? q.x : q.y) + q.w / 2]), L = Math.max(w.a + EDGE + 50, ...near.filter(q => q[1] <= c).map(q => q[1] + BETWEEN)), R = Math.min(w.b - EDGE - 50, ...near.filter(q => q[0] >= c).map(q => q[0] - BETWEEN)), W = o.w + 100;
        if (R - L < W) continue; const v = clamp(c, L + W / 2, R - W / 2); o.w = W; if (h) o.x = v; else o.y = v; hit = true; break; }
      if (hit) break; }
    if (!hit) break;
  }
}
function sumGlass(walls, ids) { let glass = 0, vent = 0; walls.forEach(w => { if (w.ext && w.rooms.some(id => ids.includes(id))) w.openings.forEach(o => { if (o.kind !== 'window') return; const a = o.w * o.h / 1e6; glass += a; vent += a * (/고정/.test(o.style) ? 0 : /미서기|미닫이/.test(o.style) ? .5 : 1); }); }); return { glass, vent }; }
