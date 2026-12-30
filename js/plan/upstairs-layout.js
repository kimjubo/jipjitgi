// 위층 한 층의 방 배치. 계단 앞에 복도를 깔고 양쪽에 방을 채운다. 순수 함수(DOM 없음). 단위 mm.
// (u, v) 좌표에서 계산한다: 계단은 늘 v가 큰 쪽 끝에서 오르고 내린다(plan-parts.drawStairs 의 규칙: 세로 계단은 남쪽, 가로 계단은 서쪽이 첫 단).
import { wallThickness } from '../core/model.js';
import { innerRect, stairSpec } from '../drawings/plan-parts.js';
import { clamp } from './geom.js';
export const CW = 1200, STAIR_W = 2100; // 복도와 계단 폭(벽 중심선)
const up1 = v => Math.ceil(v / 100 - 1e-6) * 100, near = v => Math.round(v / 100) * 100;

/** 계단 방향에 맞춘 좌표 바꾸개. vert=세로 계단 */
export const frameOf = vert => vert
  ? { vert, to: r => ({ ...r, u0: r.x, u1: r.x + r.w, v0: r.y, v1: r.y + r.h }), back: q => ({ x: q.u0, y: q.v0, w: q.u1 - q.u0, h: q.v1 - q.v0 }), face: { v0: 'N', v1: 'S', u0: 'W', u1: 'E' } }
  : { vert, to: r => ({ ...r, u0: r.y, u1: r.y + r.h, v0: -r.x - r.w, v1: -r.x }), back: q => ({ x: -q.v1, y: q.u0, w: q.v1 - q.v0, h: q.u1 - q.u0 }), face: { v0: 'E', v1: 'W', u0: 'N', u1: 'S' } };
/** 첫 단 앞에 남는 자리(안치수 mm). 옆에서 들어가는 계단은 이만큼이 문 앞 자리다 */
export function stairFoot(r, f) { const I = innerRect(r, f), s = stairSpec(r, I, f.height), L = Math.max(I.w, I.h), W = Math.min(I.w, I.h); return { ...s, foot: s.turn ? L - W / 2 - (Math.ceil(s.n / 2) - 1) * s.tread : L - (s.n - 1) * s.tread }; }

/* ---------- 방 종류별 폭. 하한은 평면 점검(advice.js)과 같은 값 ---------- */
// B 침실, G 큰 침실, E 큰 침실에 딸린 욕실·드레스룸, T 욕실, F 가족실, Y 서재, S 창고, W 세탁실
function widthOf(t, D, dw) {
  const di = D - dw, A = (m, lo) => Math.max(lo, m * 1e6 / di) + dw, r = (min, ideal, max) => { min = up1(min); max = Math.floor(max / 100) * 100; return max < min ? null : { min, ideal: clamp(near(ideal), min, max), max }; };
  if (di < 1300) return null;
  switch (t) {
    case 'B': return di < 2400 ? null : r(A(7.2, 2420), A(10.5, 2700), Math.min(4300, A(16, 2420)));
    case 'G': return di < 3000 ? null : r(A(11.2, 3020), A(13.5, 3300), Math.min(5200, A(21, 3020)));
    case 'Y': return di < 2400 ? null : r(A(6.6, 2420), A(8.5, 2500), Math.min(3900, A(13, 2420)));
    case 'F': return di < 2700 ? null : r(A(10, 2720), A(17, 3300), Math.min(6900, A(30, 2720)));
    case 'T': return di > 3600 ? r(1320 + dw, 1700 + dw, 2300) : r(A(2.7, 1320), A(4.4, 1500), Math.min(3000, A(6.6, 1320)));
    case 'E': return di >= 3100 ? r(1320 + dw, 1750 + dw, 2600) : r(A(2.6, 1320), A(4, 1400), Math.min(2900, A(6.5, 1320)));
    case 'S': return r(1050 + dw, A(3.6, 1050), Math.min(3000, A(6.5, 1050)));
    case 'W': return r(1350 + dw, A(4, 1400), Math.min(3000, A(6.5, 1350)));
  }
}
const CAP = { B: 3, G: 1, E: 1, T: 1, F: 1, Y: 1, S: 1, W: 1 };
/** 폭 X 를 채우는 방 순서들 → [[{t, w}]] */
function fills(X, D, dw, ban) {
  const sp = Object.fromEntries(Object.keys(CAP).filter(t => !ban.includes(t)).map(t => [t, widthOf(t, D, dw)]).filter(v => v[1])), out = [], n = {};
  (function go(seq, lo, hi) {
    if (seq.length && lo <= X && hi >= X && (!n.E || n.G)) out.push([...seq]); if (seq.length >= 6) return;
    for (const t in sp) { const last = seq[seq.length - 1]; if ((n[t] || 0) >= CAP[t] || lo + sp[t].min > X) continue; if (last === 'E' && seq.length === 1 && t !== 'G') continue; if (t === 'E' && seq.length && last !== 'G') continue; if (last === 'E' && seq.length > 1 && seq[seq.length - 2] !== 'G' && t !== 'G') continue;
      n[t] = (n[t] || 0) + 1; seq.push(t); go(seq, lo + sp[t].min, hi + sp[t].max); seq.pop(); n[t]--; }
  })([], 0, 0);
  return out.map(seq => { const s = seq.map(t => sp[t]), w = s.map(v => v.ideal); let d = X - w.reduce((a, b) => a + b, 0);
    for (let k = 0; k < 6 && d; k++) { const slack = s.map((v, i) => d > 0 ? v.max - w[i] : w[i] - v.min), all = slack.reduce((a, b) => a + b, 0); if (!all) break; for (let i = 0; i < w.length && d; i++) { const q = Math.sign(d) * Math.min(slack[i], Math.abs(d), up1(Math.abs(d) * slack[i] / all)); w[i] += q; d -= q; } }
    return d ? null : seq.map((t, i) => ({ t, w: w[i], ...{ min: s[i].min, max: s[i].max } })); }).filter(Boolean);
}
const WET = ['bath', 'kitchen', 'utility', 'boiler'], over = (a, b) => Math.max(0, Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0)) * Math.max(0, Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0)) / 1e6;
/** 물 쓰는 방 아래가 어디인가: 침실 위면 null(못 씀) */
function wetUnder(q, low) { const on = low.filter(r => over(q, r) > .001); if (on.some(r => WET.includes(r.type))) return Math.min(6, on.filter(r => WET.includes(r.type)).reduce((s, r) => s + over(q, r), 0) * 2 + 2); return on.some(r => ['bed', 'master'].includes(r.type)) ? null : -3; }

/** 한쪽 띠를 채운 안들. 아래층 벽 줄에 가까우면 맞춘다 */
function strips(seg, dw, low, lines, sun, ban, memo) {
  const key = [seg.u0, seg.u1, seg.v0, seg.v1, ban].join(); if (memo.has(key)) return memo.get(key);
  const D = seg.v1 - seg.v0, face = seg.up ? 'v0' : 'v1', res = [];
  for (const f of fills(seg.u1 - seg.u0, D, dw, ban)) {
    const cut = [seg.u0]; f.forEach(c => cut.push(cut[cut.length - 1] + c.w)); let line = 0;
    for (let i = 1; i < cut.length - 1; i++) { const L = lines.map(v => [Math.abs(v - cut[i]), v]).sort((a, b) => a[0] - b[0])[0]; if (!L || L[0] > 500) continue; const a = L[1] - cut[i - 1], b = cut[i + 1] - L[1]; if (a >= f[i - 1].min && a <= f[i - 1].max && b >= f[i].min && b <= f[i].max) { cut[i] = L[1]; line++; } }
    let s = line * 1.2, bad = false; const rooms = [];
    f.forEach((c, i) => {
      const q = { t: c.t, u0: cut[i], u1: cut[i + 1], v0: seg.v0, v1: seg.v1, up: seg.up, split: c.t === 'T' && D > 3800 }, w = q.u1 - q.u0, ratio = Math.max(w, D) / Math.min(w, D); rooms.push(q);
      if ('BGYF'.includes(c.t)) s += sun[face] * (c.t === 'F' ? 5 : c.t === 'Y' ? 1 : 3) - Math.max(0, ratio - 1.45) * 9; else s += (1 - sun[face]) * 2 - Math.max(0, ratio - 2.1) * 4;
      if ('TEW'.includes(c.t)) { const v = wetUnder(partsOf(q).find(p => ['bath', 'utility'].includes(p.type)), low); if (v === null) bad = true; else s += v; }
    });
    f.forEach((c, i) => { if (c.t === 'T' && partsOf(rooms[i]).length > 1) { const nb = [i - 1, i + 1].find(j => 'BG'.includes(f[j]?.t || '-')); if (nb === undefined) bad = true; else rooms[i].host = rooms[nb]; } if (c.t === 'E') rooms[i].host = rooms[f[i - 1]?.t === 'G' ? i - 1 : i + 1]; });
    if (!bad) res.push({ rooms, s });
  }
  res.sort((a, b) => b.s - a.s); memo.set(key, res); return res;
}
/** 칸 하나를 실제 방들로. E 는 바깥쪽 욕실 + 복도 쪽 드레스룸, 깊은 T 는 복도 쪽 욕실 + 바깥쪽 붙박이장 */
function partsOf(q) {
  const D = q.v1 - q.v0, cut = (d, a, b) => { const m = q.up ? q.v0 + d : q.v1 - d; return [{ ...q, ...(q.up ? { v1: m } : { v0: m }), ...a }, { ...q, ...(q.up ? { v0: m } : { v1: m }), ...b }]; };
  if (q.t === 'E') return D >= 3300 ? cut(clamp(near(D * .52), 1800, 2400), { type: 'bath', name: '욕실', k: 'eb' }, { type: 'dress', name: '드레스룸', k: 'ed' }) : [{ ...q, type: 'bath', name: '욕실', k: 'eb' }];
  if (q.split) return cut(D - 2400, { type: 'dress', name: '드레스룸', k: 'td' }, { type: 'bath', name: '욕실', k: 't' });
  const [type, name] = { B: ['bed', '침실'], G: ['bed', '큰 침실'], T: ['bath', '욕실'], F: ['living', '가족실'], Y: ['study', '서재'], S: ['storage', '창고'], W: ['utility', '세탁실'] }[q.t]; return [{ ...q, type, name, k: q.t }];
}

/** 원하는 방 구성과 얼마나 맞나 */
function program(rooms, area, kind, fi) {
  const n = t => rooms.filter(r => r.t === t).length, beds = n('B') + n('G'), want = kind === 'room' ? 1 : area < (kind === 'half' ? 36 : 40) ? 1 : area < 64 ? 2 : 3 - (fi >= 2 ? 1 : 0);
  if (!beds || n('T') !== 1) return null; if (kind === 'room' && (beds !== 1 || n('F') || n('E'))) return null; if (kind !== 'room' && beds > want + 1) return null; if (kind === 'half' && area > 44 && beds < 2 && !n('F') && !n('Y')) return null;
  let s = -Math.abs(beds - want) * 7; if (n('E')) s += area > 72 ? 4 : -4; if (n('F')) s += area > 66 ? 7 : -3; if (n('S')) s += area > 45 ? 3 : 0; if (n('W')) s += area > 90 ? 3 : -2; if (n('Y')) s += area > 85 || fi >= 2 ? 3 : -1; return s + (n('G') ? 2 : 0);
}

/** 복도 길이 다듬기: 끝 방이 복도 끝을 먹어서 넓어진다 */
function trimHall(hall, top, bot, S, side) {
  for (const end of ['u0', 'u1']) {
    const o = end === 'u0' ? 'u1' : 'u0', sg = end === 'u0' ? 1 : -1, first = a => a.length ? a.reduce((p, q) => (q[end] - p[end]) * sg < 0 ? q : p) : null, a = first(top), b = first(bot), at = r => r && Math.abs(r[end] - hall[end]) < 1;
    const opts = [[a, b, top], [b, a, bot]].map(([x, y, list]) => {
      if (!at(x) || x.fix) return null; const cut = x[o], h = x.v1 - x.v0 + CW, w = Math.abs(x.u1 - x.u0); if (h / w > (x.t === 'E' ? 2.6 : 1.75) || h > 6500) return null;
      if (at(y) && (y[o] - cut) * sg < (y.fix ? 900 : 1150)) return null; if (Math.abs(hall[o] - cut) < 1000) return null;
      if (side === end && S && Math.abs(S[o] - hall[end]) < 1) return null; if (!side && ((end === 'u0' ? S.u1 - cut : cut - S.u0) < 1500)) return null; // 계단 앞은 막지 않는다
      const next = list.filter(r => r !== x && (r[end] - cut) * sg > -1); if (!next.length && !at(y)) return null; return { x, cut, gain: w - Math.max(0, h / w - 1.4) * 1500 };
    }).filter(Boolean).sort((p, q) => q.gain - p.gain);
    if (opts[0]) { const { x, cut } = opts[0]; if (x.up) x.v1 = hall.v1; else x.v0 = hall.v0; x.grown = true; hall[end] = cut; }
  }
}

/**
 * 층 하나의 배치 후보. S=계단(집 좌표), low=아래층 방들, f=계단이 있는 아래층(derive 결과), lift=엘리베이터 방 목록
 * → [{rooms:[{type,name,x,y,w,h,k,key,host}], links:[[key,key,종류]], score, area, vert}]
 */
export function layouts({ S: S0, low: low0, f, sys, climate, kind, fi, cap = Infinity, max = Infinity, lifts = [], sunOf }) {
  const vert = S0.h >= S0.w, T = frameOf(vert), S = T.to(S0), low = low0.filter(r => r.type !== 'void').map(T.to), foot = stairFoot(f.rooms.find(r => r.id === S0.id) || S0, f), dw = wallThickness(sys, true, climate) / 2 + wallThickness(sys, false) / 2;
  const sun = Object.fromEntries(['u0', 'u1', 'v0', 'v1'].map(k => [k, sunOf(T.face[k])])), us = [...new Set(low.flatMap(r => [r.u0, r.u1]))].sort((a, b) => a - b), vs = [...new Set(low.flatMap(r => [r.v0, r.v1]))].sort((a, b) => a - b), L = lifts.map(T.to);
  const full = low.reduce((s, r) => s + (r.u1 - r.u0) * (r.v1 - r.v0), 0) / 1e6, memo = new Map(), sA = (S.u1 - S.u0) * (S.v1 - S.v0) / 1e6, found = [];
  const covered = R => { const a = low.reduce((s, r) => s + over(R, r), 0); return a > (R.u1 - R.u0) * (R.v1 - R.v0) / 1e6 - .01; };
  for (const side of foot.foot >= 780 ? [null, 'u0', 'u1'] : [null]) { // null=복도가 계단 끝 앞, u0·u1=복도가 계단 옆(계단이 복도의 u0·u1 끝)
    const c0 = side ? S.v1 - CW : S.v1, c1 = c0 + CW, Rs = [];
    const V0 = [...new Set([...vs, S.v0, c0 - 2700, c0 - 3300])].filter(v => c0 - v === 0 || (c0 - v >= 1500 && c0 - v <= 5300)), V1 = [...new Set([...vs, c1 + 2700, c1 + 3300, c1 + 3600])].filter(v => v - c1 === 0 || (v - c1 >= 1500 && v - c1 <= 5300));
    const U = [...new Set([...us, ...(kind === 'wide' ? [] : [S.u0 - 1800, S.u0 - 3300, S.u1 + 1800, S.u1 + 3300])])].sort((a, b) => a - b);
    for (const v0 of V0) for (const v1 of V1) { if (v1 - v0 < 2700) continue; for (const u0 of U) for (const u1 of U) {
      if (u1 - u0 < 2100) continue; const inR = S.u0 >= u0 && S.u1 <= u1, R = { u0, u1, v0, v1 };
      if (!side) { if (!inR || S.v0 > v0) continue; } else if (inR) { if (S.v0 > v0 || S[side] !== R[side]) continue; } else if (S[side === 'u0' ? 'u1' : 'u0'] !== R[side]) continue;
      if (!covered(R)) continue; const stick = over(R, S), area = (u1 - u0) * (v1 - v0) / 1e6 + sA - stick; if (area > cap || area > max) continue;
      const part = area / full; if (kind === 'half' && (part < .34 || part > .7)) continue; if (kind === 'room' && (area < 20 || area > 46)) continue; if (kind === 'wide' && part < .4) continue;
      const odd = [[v0, vs], [v1, vs], [u0, us], [u1, us]].filter(([v, l]) => !l.includes(v)).length; // 아래층 벽이 없는 자리에서 끊으면 감점
      Rs.push({ R, area, base: (kind === 'wide' ? part * 105 : kind === 'half' ? -Math.abs(part - .5) * 45 : -Math.abs(area - 32) * .8) - odd * 3.5 });
    } }
    Rs.sort((a, b) => b.base - a.base);
    for (const { R, area, base } of Rs.slice(0, kind === 'wide' ? 12 : 26)) {
      const S1 = S.v0 < c0 && S.u1 > R.u0 && S.u0 < R.u1 ? S : null, hit = L.filter(l => over(l, R) > .01); // R 안에 걸리는 계단·엘리베이터
      const segs = []; let ok = true;
      for (const up of [true, false]) { const v0 = up ? R.v0 : c1, v1 = up ? c0 : R.v1; if (v1 <= v0) continue; const blocks = [...(up && S1 ? [S1] : []), ...hit.filter(l => up ? l.v1 <= c0 + 1 : l.v0 >= c1 - 1)].sort((a, b) => a.u0 - b.u0);
        if (blocks.some(l => l !== S1 && (up ? l.v1 !== c0 || l.v0 > v0 : l.v0 !== c1 || l.v1 < v1))) ok = false; let a = R.u0; for (const l of [...blocks, { u0: R.u1, u1: R.u1 }]) { if (l.u0 - a > 1) segs.push({ up, u0: a, u1: l.u0, v0, v1 }); a = Math.max(a, l.u1); } }
      if (hit.some(l => l.v0 < c1 - 1 && l.v1 > c0 + 1)) ok = false; if (!ok || !segs.length) continue;
      const keep = segs.length === 1 ? 60 : segs.length === 2 ? 26 : 13, ban = kind === 'room' ? ['F', 'E', 'W'] : area < 45 ? ['W'] : [], all = segs.map(g => { const list = strips(g, dw, low, us, sun, ban, memo), T_ = list.filter(v => v.rooms.some(r => r.t === 'T')); return [...new Set([...list.slice(0, keep), ...T_.slice(0, 8), ...list.filter(v => v.rooms.some(r => r.t === 'G')).slice(0, 6), ...list.filter(v => v.rooms.some(r => r.t === 'F')).slice(0, 6)])]; });
      if (all.some(l => !l.length)) continue; let combos = [{ rooms: [], s: 0 }];
      for (const l of all) combos = combos.flatMap(c => l.map(v => ({ rooms: [...c.rooms, ...v.rooms], s: c.s + v.s }))).filter(c => Object.keys(CAP).every(t => t === 'B' || c.rooms.filter(r => r.t === t).length <= CAP[t]));
      const good = combos.map(c => { const g = program(c.rooms, area, kind, fi); return g === null ? null : { ...c, s: base + c.s + g }; }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 5);
      for (const c of good) { const v = finish(c, R, c0, c1, side, area); if (v) found.push(v); }
    }
  }
  return found.sort((a, b) => b.score - a.score);

  function finish(c, R, c0, c1, side, area) {
    const map = new Map(c.rooms.map(r => [r, { ...r }])), rs = [...map.values()]; rs.forEach(r => { if (r.host) r.host = map.get(r.host); });
    const hall = { u0: R.u0, u1: R.u1, v0: c0, v1: c1 }; if (side && S.u0 >= R.u0 && S.u1 <= R.u1) hall[side] = side === 'u0' ? S.u1 : S.u0;
    const inside = S.u0 >= R.u0 && S.u1 <= R.u1 && !side && S.v0 < c0, fixed = [...(inside ? [{ ...S, up: true, fix: true }] : []), ...L.filter(l => over(l, R) > .01).map(l => ({ ...l, up: l.v1 <= c0 + 1, fix: true }))];
    trimHall(hall, [...rs.filter(r => r.up), ...fixed.filter(r => r.up)], [...rs.filter(r => !r.up), ...fixed.filter(r => !r.up)], S, side); if (hall.u1 - hall.u0 < 1000) return null;
    const out = [{ key: 'hall', type: 'hall', name: '복도', ...hall }, { key: 'st', type: 'stairs', name: '계단', ...S }], links = [['st', 'hall', side ? 'side' : 'open']];
    L.forEach((l, i) => { out.push({ key: 'lift' + i, type: 'lift', name: '엘리베이터', ...l }); links.push(['lift' + i, 'hall', 'lift']); });
    rs.forEach((r, i) => { r.key = 'q' + i; const flat = r.grown; for (const p of partsOf(flat && r.t !== 'E' && r.t !== 'T' ? r : r)) out.push({ ...p, key: p.k === 'eb' || p.k === 'td' ? r.key + 'b' : r.key }); });
    rs.forEach(r => { const ps = partsOf(r); if (r.t === 'E') { if (ps.length > 1) links.push([r.key, r.host.key, 'slide'], [r.key + 'b', r.key, 'slide']); else links.push([r.key + 'b', r.host.key, 'slide']); } else { links.push([r.key, 'hall', r.t === 'F' ? 'wide' : 'BGY'.includes(r.t) ? 'hinge' : 'slide']); if (ps.length > 1) links.push([r.key + 'b', r.host.key, 'slide']); } });
    const hA = (hall.u1 - hall.u0) * CW / 1e6;
    return { rooms: out.map(q => ({ key: q.key, type: q.type, name: q.name, ...T.back(q) })), links, score: c.s - Math.max(0, hA / area - .1) * 80, area, vert, side };
  }
}
