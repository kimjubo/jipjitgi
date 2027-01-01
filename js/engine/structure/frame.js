// 구조 예비 검토: 하중이 위에서 아래로 내려오는 길(장선·서까래·헤더·스터드), 지진·바람 벽량, 기초. 순수 함수.
import { ROOM_TYPES, unionRects } from '../../core/model.js';
import { LIVE, beam, deadLoads, n, overlap, pickHeader, pickJoist, roofSnow, stud, sum, SIZES } from './base.js';
import { liveAbove, liveTotal, partyWall } from './complex.js';

const rows = r => ({ x: r.x, y: r.y, w: r.w, h: r.h });
const solid = r => !ROOM_TYPES[r.type]?.noArea && r.type !== 'stairs' && r.type !== 'lift';

/** 조적: 0.5B 칸막이는 바닥판을 못 받친다. 방 가운데를 지나는 두 방향에서 바깥벽 사이 거리 중 짧은 쪽을 경간으로 본다 */
function brickSpan(f, r) {
  const through = (c, k, s) => { const iv = f.rects.filter(q => c > q[k === 'x' ? 'y' : 'x'] && c < q[k === 'x' ? 'y' : 'x'] + q[k === 'x' ? 'h' : 'w']).map(q => [q[k], q[k] + q[s]]).sort((a, b) => a[0] - b[0]), m = r[k] + r[s] / 2; let run = null; for (const [a, b] of iv) { if (run && a <= run[1] + 1) run[1] = Math.max(run[1], b); else { if (run && m <= run[1]) break; run = [a, b]; } } return run ? run[1] - run[0] : r[s]; };
  const x = through(r.y + r.h / 2, 'x', 'w'), y = through(r.x + r.w / 2, 'y', 'h'); return { short: Math.min(x, y), long: Math.max(x, y), axis: x <= y ? 'x' : 'y' };
}
/** 층마다 방 위에 무엇이 있나: floor(윗층 바닥) | flat(평지붕) | roof(경사지붕, 천장만) */
export function covers(p, d) {
  return d.floors.map((f, i) => f.rooms.map(r => {
    const up = d.floors[i + 1], over = up ? sum(up.rooms.filter(solid), q => overlap(r, q)) : 0, hole = up ? sum(up.rooms.filter(q => !solid(q)), q => overlap(r, q)) : 0, A = r.w * r.h;
    const kind = ['stairs', 'lift'].includes(r.type) && hole >= over && up ? 'open' : over > A * .02 ? 'floor' : up && hole > A * .5 ? 'open' : !up && d.mainRoof?.type !== '평지붕' ? 'roof' : 'flat';
    return { room: r, kind, over, short: Math.min(r.w, r.h), long: Math.max(r.w, r.h), axis: r.w <= r.h ? 'x' : 'y', ...(p.house.system === '조적' ? brickSpan(f, r) : {}) };
  }));
}

/** 하중 전달. at(층, 방향, 벽위치, 지점) → 벽 꼭대기에 오는 {D, L, S} kN/m */
export function loadPath(p, d, o) {
  const W = deadLoads(p, o), cv = covers(p, d), top = d.floors.length - 1, rf = d.mainRoof, sn = rf ? roofSnow(o, rf.pitch) : { S: 0 }, flatS = roofSnow(o, 0).S, oh = (rf?.overhang || 0) / 1000;
  const liveUp = liveAbove(p, d), half = c => W.frame ? null : c; // RC·조적은 네 변으로 나눠 받는다
  const share = (c, dir) => { const perp = dir === 'h' ? 'y' : 'x'; return c.axis === perp ? c.short / 2000 : half(c) ? c.short / 4000 : .3; };
  const roofTrib = (w, f) => {
    if (!rf || rf.type === '평지붕') return 0; const b = rf.bbox, slopeY = rf.type === '박공' ? p.house.roof.ridge === 'x' : 'NS'.includes(p.house.roof.low || 'S'), perp = w.dir === (slopeY ? 'h' : 'v'), run = (slopeY ? b.h : b.w) / 1000;
    if (rf.wings?.length > 1) { // ㄱ·ㄷ자: 그 벽이 붙은 날개의 폭으로 본다. 두 날개에 걸치면 큰 쪽
      if (!w.ext) return 0; const mid = (w.a + w.b) / 2, [x, y] = w.dir === 'h' ? [mid, w.at] : [w.at, mid];
      return oh + Math.max(.3, ...rf.wings.filter(({ rect: q }) => x >= q.x - 1 && x <= q.x + q.w + 1 && y >= q.y - 1 && y <= q.y + q.h + 1).map(({ rect: q, ridge }) => rf.type === '모임' ? Math.min(q.w, q.h) / 4000 : w.dir === (ridge === 'x' ? 'h' : 'v') ? (ridge === 'x' ? q.h : q.w) / 4000 : .3));
    }
    if (rf.type === '모임') return w.ext ? Math.min(b.w, b.h) / 4000 + oh : 0;
    if (rf.type === '박공') return !w.ext ? 0 : perp ? run / 4 + oh : .3 + oh;
    if (!perp) return w.ext ? .3 + oh : 0;
    if (!o.innerBearing) return w.ext ? run / 2 + oh : 0;
    return sum(w.rooms.map(id => f.rooms.find(r => r.id === id)).filter(Boolean), r => (slopeY ? r.h : r.w) / 2000) + (w.ext ? oh : 0);
  };
  function at(i, dir, pos, c, depth = 0) {
    const f = d.floors[i], w = f?.walls.find(v => v.dir === dir && Math.abs(v.at - pos) <= 200 && c >= v.a - 1 && c <= v.b + 1), z = { D: 0, L: 0, S: 0 }; if (!w || depth > 6) return z;
    for (const id of w.rooms) { const v = id && cv[i].find(q => q.room.id === id); if (!v) continue; const t = share(v, dir);
      if (v.kind === 'floor') { z.D += t * W.floor; z.L += t * liveUp(i, v.room); } else if (v.kind === 'flat') { z.D += t * W.flat; z.S += t * Math.max(i < top ? LIVE.floor : LIVE.roof, flatS); } else if (v.kind === 'roof' && W.frame) { z.D += t * W.ceil; z.L += t * LIVE.ceil; } }
    if (i === top) { const t = roofTrib(w, f); z.D += t * W.roof / Math.cos(Math.atan(rf?.pitch || 0)); z.S += t * Math.max(LIVE.roof, sn.S); if (w.ext && rf && rf.type !== '평지붕') z.D += Math.max(0, (rf.zAt(dir === 'h' ? c : pos, dir === 'h' ? pos : c) - f.z1) / 1000) * W.ext; }
    else { const u = d.floors[i + 1].walls.find(v => v.dir === dir && Math.abs(v.at - pos) <= 200 && c >= v.a && c <= v.b); if (u) { const q = at(i + 1, dir, u.at, c, depth + 1); z.D += q.D + d.floors[i + 1].height / 1000 * (u.ext ? W.ext : W.int); z.L += q.L; z.S += q.S; } }
    return z;
  }
  return { W, cv, at, liveUp, soil: o.soil, snow: sn, flatS, roofLive: Math.max(LIVE.roof, sn.S), oh };
}

/** 방마다 장선·평지붕 장선·천장 장선(목구조) 또는 슬래브(RC). 평지붕은 단열재 235mm가 들어가야 해서 2x10부터 */
export function spans(p, d, o, lp) {
  const out = [], top = d.floors.length - 1;
  lp.cv.forEach((list, i) => list.forEach(c => {
    if (c.kind === 'open') return;
    const L = c.short, base = { floor: i, fid: d.floors[i].id, floorName: d.floors[i].name, room: c.room, kind: c.kind, span: L, axis: c.axis };
    if (p.house.system === '목구조' || lp.W.frame) {
      const snow = Math.max(i < top ? LIVE.floor : LIVE.roof, lp.flatS), [D, Lv, opt, limit] = c.kind === 'floor' ? [lp.W.floor, lp.liveUp(i, c.room), {}, '2x12'] : c.kind === 'flat' ? [lp.W.flat, snow, { CD: i < top ? 1 : 1.15 }, '2x12'] : [lp.W.ceil, LIVE.ceil, { limL: 240 }, '2x12'];
      const g = pickJoist(o, L, D, Lv, { ...opt, sizes: c.kind === 'roof' ? undefined : c.kind === 'flat' ? ['2x10', '2x12'] : ['2x8', '2x10', '2x12'] }); out.push({ ...base, ...g, D, Lv, max: Math.max(...g.all.map(a => a.max)), limit });
    } else { const s = slab(o, L, c.kind === 'floor' ? lp.W.floor : c.kind === 'roof' ? lp.W.roof : lp.W.flat, c.kind === 'floor' ? lp.liveUp(i, c.room) : i < top ? LIVE.floor : Math.max(LIVE.roof, lp.flatS), p.house.system === '조적' || d.floors[i].rooms.length < 2, c.kind === 'floor' ? o.slabT : o.slabT - 10); out.push({ ...base, ...s }); } // 지붕 판은 바닥판보다 10 얇게(기본 210/200, 도면·물량과 같은 값)
  }));
  return out;
}
const BAR = { D10: 71.3, D13: 126.7, D16: 198.6 };
/** 폭 1m당 철근 As(㎟)를 채우는 간격 */
export const bars = (As, t, prefer = ['D10', 'D13', 'D16']) => { for (const b of prefer) { const s = Math.min(Math.floor(BAR[b] * 1000 / As / 50) * 50, Math.min(3 * t, 450) >= 300 ? 300 : Math.floor(3 * t / 50) * 50); if (s >= 100) return { bar: b, s, As: BAR[b] * 1000 / s }; } return { bar: 'D16', s: 100, As: 1986 }; };
export function slab(o, L, D, Lv, simple = false, t = o.slabT) { // simple: 이어지는 옆 판이 없어 양 끝이 단순히 얹힌 판
  const k0 = simple ? 20 : 24, need = L / k0, de = t - 30, wu = 1.2 * D + 1.6 * Lv, Mu = wu * (L / 1000) ** 2 / 8, As = Mu * 1e6 / (.85 * 400 * .9 * de), min = .002 * 1000 * t, k = bars(Math.max(As, min), t);
  return { size: `슬래브 ${t}`, t, max: t * k0, k0, fits: need <= t, ok: need <= t, ratio: need / t, by: '두께', D, Lv, rebar: k, As, min,
    calc: [`최소 두께 = 짧은 변/${k0} = ${n(L, 0)}/${k0} = ${n(need, 0)}mm, 지금 ${t}mm (${simple ? '양 끝이 그냥 얹힌 판' : '한쪽이 옆 판과 이어진 판'}, 처짐 계산을 안 할 때 쓰는 값)`, `계수하중 1.2×${n(D, 2)} + 1.6×${n(Lv, 1)} = ${n(wu, 1)} kN/㎡`, `휨모멘트(안전하게 단순지지) = ${n(Mu, 1)} kN·m/m`, `필요 철근 ${n(As, 0)}㎟/m, 최소 철근 0.002×1000×${t} = ${n(min, 0)}㎟/m`, `아래 철근 ${k.bar}@${k.s} (${n(k.As, 0)}㎟/m) 이상`] };
}

/** 서까래와 용마루보 */
export function rafters(p, d, o, lp) {
  const r = d.mainRoof; if (!r || r.type === '평지붕' || !lp.W.frame) return null;
  const top = d.floors.at(-1), R = p.house.roof, slopeY = r.type === '박공' ? R.ridge === 'x' : r.type === '모임' ? r.bbox.h <= r.bbox.w : 'NS'.includes(R.low || 'S'), wing = r.wings?.length > 1 ? r.wings : null, wide = w => r.type === '모임' ? Math.min(w.rect.w, w.rect.h) : w.ridge === 'x' ? w.rect.h : w.rect.w, run = wing ? Math.max(...wing.map(wide)) : slopeY ? r.bbox.h : r.bbox.w, rooms = top.rooms;
  let span = r.type === '외쪽' ? run : run / 2, how = r.type === '외쪽' ? '양끝 벽에만 얹힘' : '벽에서 용마루보까지';
  if (r.type === '외쪽' && o.innerBearing) { span = Math.max(...rooms.map(q => slopeY ? q.h : q.w)); how = '안쪽 벽이 서까래 밑까지 올라가 받침'; }
  const cos = Math.cos(Math.atan(r.pitch)), g = pickJoist(o, span, lp.W.roof / cos, lp.roofLive, { CD: 1.15, cos, limL: 240, limT: 180, sizes: ['2x8', '2x10', '2x12'] });
  const out = { ...g, span, how, cos, slopeY, max: Math.max(...g.all.map(a => a.max)), type: r.type, D: lp.W.roof / cos, Lv: lp.roofLive, ridge: null };
  if (r.type === '박공') out.ridge = (wing || [{ rect: r.bbox, ridge: slopeY ? 'x' : 'y' }]).map(({ rect: q, ridge }) => { // 용마루보(날개마다 재고 가장 센 것): 양 박공벽 + 용마루선을 가로지르는 막힌 안벽이 받친다
    const X = ridge === 'x', wd = X ? q.h : q.w, line = X ? q.y + q.h / 2 : q.x + q.w / 2, s0 = X ? q.x : q.y, s1 = s0 + (X ? q.w : q.h), sup = top.walls.filter(w => w.dir === (X ? 'v' : 'h') && w.at >= s0 && w.at <= s1 && w.a <= line && w.b >= line && !w.openings.some(u => line > w.a + u.off - 60 && line < w.a + u.off + u.w + 60)).map(w => w.at);
    const pts = [...new Set([s0, ...sup, s1])].sort((a, b) => a - b), gap = Math.max(...pts.slice(1).map((v, i) => v - pts[i])), t = wd / 2000;
    const post = Math.max(...pts.map((v, i) => ((pts[i + 1] ?? v) - (pts[i - 1] ?? v)) / 2000)) * t * (out.D + out.Lv); // 가장 무거운 받침 기둥 kN
    return { span: gap, pts, line, trib: t, ...pickHeader(o, gap, t * out.D, t * out.Lv, 1.15, true), post };
  }).reduce((a, b) => b.ratio > a.ratio ? b : a);
  return out;
}

/** 문·창·오픈 위 헤더 */
export function headers(p, d, o, lp) {
  if (!lp.W.frame) return [];
  return d.floors.flatMap((f, i) => f.walls.flatMap(w => w.openings.map(q => { const c = w.a + q.off + q.w / 2, z = lp.at(i, w.dir, w.at, c), snowOn = z.S > 0, D = z.D + .3, L = Math.max(z.L, z.S, .75 * (z.L + z.S)), g = pickHeader(o, q.w + 38, D, L, snowOn && z.S > z.L ? 1.15 : 1);
    return { ...g, id: q.id, floor: i, fid: f.id, floorName: f.name, name: q.style, kind: q.kind, w: q.w, ext: w.ext, D, L, rooms: w.rooms, x: q.x, y: q.y, dir: q.dir }; })));
}
/** 가장 무거운 벽의 스터드 */
export function studs(p, d, o, lp, qz) {
  if (!lp.W.frame) return []; const out = [];
  d.floors.forEach((f, i) => { for (const ext of [true, false]) { let best = null; f.walls.filter(w => w.ext === ext).forEach(w => { const z = lp.at(i, w.dir, w.at, (w.a + w.b) / 2), P = (z.D + Math.max(z.L, z.S, .75 * (z.L + z.S)) + f.height / 2000 * (ext ? lp.W.ext : lp.W.int)) * o.spacing / 1000; if (!best || P > best.P) best = { P, w }; });
    if (best) { const sz = ext ? 140 : 89, H = f.height - 114, wall = i === d.floors.length - 1 ? H : H - 253; out.push({ floor: i, floorName: f.name, ext, size: ext ? '2x6' : '2x4', H: wall, P: best.P, ...stud(o, sz, wall, best.P, ext ? .65 * qz * 1.4 : .25 * .65) }); } } });
  return out;
}

/** 지진·바람이 미는 힘과 버티는 벽 */
export function lateral(p, d, o, lp) {
  const W = lp.W, F = d.floors, sys = p.house.system, rf = d.mainRoof, S = o.zone === 'II' ? .14 : .22, Fa = 1.4, SDS = S * 2.5 * Fa * 2 / 3, Rr = { 목구조: 6, 경량철골: 6, 철근콘크리트: 4, 조적: 1.5 }[sys] || 4, Cs = SDS / Rr;
  const wallW = F.map(f => sum(f.walls, w => (w.len * f.height - sum(w.openings, q => q.w * q.h) * .8) / 1e6 * (w.ext ? W.ext : W.int)));
  const lv = F.map((f, i) => { const up = F[i + 1], roofs = sum(d.roofs.filter(r => r.level === i), r => r.planArea * (r.type === '평지붕' ? W.flat : W.roof / Math.cos(Math.atan(r.pitch)) + (W.frame ? W.ceil : 0) + (lp.snow.S > 1.5 ? .2 * lp.snow.S : 0))); return { w: roofs + (up ? up.area * W.floor + wallW[i + 1] / 2 : 0) + wallW[i] / 2, h: (f.z1 - F[0].z0) / 1000 }; });
  const Wt = sum(lv, l => l.w), V = Cs * Wt, den = sum(lv, l => l.w * l.h) || 1, Fi = lv.map(l => V * l.w * l.h / den);
  const q = .5 * 1.225 * o.wind ** 2 / 1000, G = 2.0, Cf = 1.3, pw = q * G * Cf; // kN/㎡
  const cap = W.frame ? { w: 4.5, e: 3.2 } : sys === '철근콘크리트' ? { w: 98, e: 98 } : null, load = W.frame ? { w: .65, e: .7 } : { w: 1, e: 1 };
  const party = sys === '철근콘크리트' ? partyWall(p, d) : () => false; // 여러 집 건물의 세대 벽·계단실 벽은 콘크리트라 같이 버틴다
  const dirs = F.flatMap((f, i) => ['x', 'y'].map(dir => {
    const b = f.bbox, face = (dir === 'x' ? b.h : b.w) / 1000, above = sum(F.slice(i + 1), g => (dir === 'x' ? g.bbox.h : g.bbox.w) / 1000 * g.height / 1000), rise = (rf?.rise || 0) / 1000, rb = rf?.bbox || b, rw = (dir === 'x' ? rb.h : rb.w) / 1000, tri = rf?.type === '박공' && (p.house.roof.ridge === 'x') === (dir === 'x');
    const area = face * f.height / 2000 + above + rise * rw * (tri ? .5 : 1), wind = pw * area * load.w, eq = sum(Fi.slice(i), v => v) * load.e, wd = dir === 'x' ? 'h' : 'v', min = Math.max(900, f.height / 3.5);
    const lines = new Map(); let eff = 0, extTot = 0, extEff = 0; const segs = [];
    f.walls.filter(w => w.dir === wd && (w.ext || o.innerShear || party(w, i))).forEach(w => { let s = 0, sum1 = 0; const ends = [...w.openings.map(q => [q.off, q.off + q.w]), [w.len, w.len]]; for (const [a, z] of ends) { const L = a - s; if (L >= min) { const k = Math.min(1, 2 * L / f.height); sum1 += L * k; segs.push({ dir: wd, at: w.at, a: w.a + s, b: w.a + a, k }); } s = Math.max(s, z); }
      if (w.ext) { extTot += w.len; extEff += segs.filter(g => g.at === w.at && g.a >= w.a && g.b <= w.b).reduce((t, g) => t + g.b - g.a, 0); } eff += sum1; const l = lines.get(w.at) || { len: 0, eff: 0, face: w.face }; l.len += w.len; l.eff += sum1; lines.set(w.at, l); });
    const need = cap ? Math.max(wind / cap.w, eq / cap.e) : null; return { floor: i, fid: f.id, floorName: f.name, dir, wind, eq, area, eff: eff / 1000, extRatio: extTot ? extEff / extTot : 0, need, gov: cap && wind / cap.w > eq / cap.e ? '바람' : '지진', segs, lines: [...lines].map(([at, l]) => ({ at, ...l })), unit: eff ? Math.max(wind, eq) / (eff / 1000) : 99, min }; }));
  dirs.forEach(x => { const up = dirs.filter(y => y.dir === x.dir && y.floor >= x.floor); x.uplift = up.every(y => y.eff > 0) ? sum(up, y => y.unit * F[y.floor].height / 1000) : null; }); // 벽 끝을 드는 힘 kN. 막힌 벽이 없으면 못 구함
  return { S, Fa, SDS, R: Rr, Cs, W: Wt, V, Fi, q, pw, G, Cf, cap, load, dirs, wallW };
}

/** 기초: 집 전체 무게와 벽 밑 줄하중 */
export function footing(p, d, o, lp, lat) {
  const f = p.house.foundation, F = d.floors, A = sum(d.footprint, r => r.w * r.h) / 1e6, live = liveTotal(p, d) + sum(d.roofs, r => r.planArea) * Math.max(LIVE.roof, lp.snow.S) * .75, thick = f.thick || 300, base = A * (thick / 1000 * 24 + 1.5), house = lat.W + lat.wallW[0] / 2, mat = /매트/.test(f.type);
  const bw = lp.W.frame ? 140 : 200, self = mat ? thick / 1000 * 24 + 3.5 : 24 * .25 + 18 * Math.max(0, f.depth - 250) / 1000;
  let line = 0, where = '', B = 600, edge = 0; F[0]?.walls.forEach(w => { const z = lp.at(0, w.dir, w.at, (w.a + w.b) / 2), v = z.D + Math.max(z.L, z.S, .75 * (z.L + z.S)) + F[0].height / 1000 * (w.ext ? lp.W.ext : lp.W.int); const wB = mat ? bw + thick * (w.ext ? 1 : 2) : 600, e = v / (wB / 1000) + self; if (e > edge) { edge = e; B = wB; line = v; where = w.rooms.map(id => F[0].rooms.find(r => r.id === id)?.name).filter(Boolean).join('·') + (w.ext ? ' 바깥벽' : ' 사이 벽'); } });
  const avg = (house + live + base) / (A || 1), press = mat ? Math.max(avg, edge) : edge, needB = mat ? null : Math.ceil(line / Math.max(5, o.soil - self) * 1000 / 50) * 50, rb = bars(.002 * 1000 * thick / 2, thick, ['D10', 'D13', 'D16']);
  return { type: f.type, A, house, live, base, line, where, B, avg, edge, press, needB, thick, mat, ok: press <= o.soil, avgOk: avg <= o.soil, ratio: press / o.soil, rebar: rb, depth: f.depth,
    calc: [`집 무게 ${n(house, 0)}kN + 사람·가구·눈 ${n(live, 0)}kN + 기초판 ${n(base, 0)}kN = ${n(house + live + base, 0)}kN (약 ${n((house + live + base) / 9.81, 0)}톤)`, `평균 접지압 = ÷ ${n(A)}㎡ = ${n(avg)} kN/㎡`, `가장 무거운 벽(${where}) 아래 줄하중 ${n(line)} kN/m`, `벽 밑 접지압 = ${n(line)} ÷ ${n(B / 1000, 2)}m + 기초 자체 ${n(self)} = ${n(edge)} kN/㎡${mat ? ' (바깥벽은 안쪽으로만, 안벽은 양쪽으로 매트 두께만큼 퍼진다고 봄)' : ''}`, `허용지내력 ${n(o.soil, 0)} kN/㎡ → ${n(press / o.soil * 100, 0)}%`, ...(needB ? [`줄기초라면 필요한 폭 약 ${needB}mm`] : [])] };
}

/** 윗층이 아래층 밖으로 튀어나온 곳, 아래 벽이 없는 윗벽 */
export function continuity(d) {
  const out = []; d.floors.slice(1).forEach((f, k) => { const low = d.floors[k], over = unionRects(f.rects, low.rects); if (over.length) out.push({ kind: 'cantilever', floor: f.name, area: sum(over, r => r.w * r.h) / 1e6, depth: Math.max(...over.map(r => Math.min(r.w, r.h))), rects: over.map(rows), fid: f.id });
    f.walls.forEach(w => { const got = sum(low.walls.filter(v => v.dir === w.dir && Math.abs(v.at - w.at) <= 250), v => Math.max(0, Math.min(v.b, w.b) - Math.max(v.a, w.a))); if (w.ext && got < w.len * .9 && !over.some(r => w.dir === 'h' ? w.at >= r.y - 1 && w.at <= r.y + r.h + 1 : w.at >= r.x - 1 && w.at <= r.x + r.w + 1)) out.push({ kind: 'offset', floor: f.name, fid: f.id, len: w.len - got, wall: w }); }); });
  return out;
}
export { beam, SIZES };
