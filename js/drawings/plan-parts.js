// 평면도 부품: 벽 단면, 창호 기호, 위생기구·주방가구 자동 배치. 입력은 집 좌표 mm, V(시야)가 종이 mm로 바꾼다.
import { LW, line, rect, poly, path, circle, text, hatch, loops, textW } from './frame.js';
import { SYSTEMS, systemLayers, ROOM_TYPES, outlineLoops, unionRects } from '../core/model.js';
import { fixturesOf } from './sys/fixtures.js'; // 물 쓰는 기구 자리는 설비도와 같은 계산을 쓴다
import { swing } from './sys/base.js';
import { carBox, liftDoors } from '../engine/lift.js';

/** 시야: 집 좌표 → 종이. V.x(집x) V.y(집y) V.k(배율) */
export const viewport = (ox, oy, k) => ({ k, x: v => ox + v * k, y: v => oy + v * k, r: a => [ox + a.x * k, oy + a.y * k, a.w * k, a.h * k], box: a => ({ x: ox + a.x * k, y: oy + a.y * k, w: a.w * k, h: a.h * k }) });
const hit = (a, b, m = 0) => a.x < b.x + b.w - 1 + m && b.x < a.x + a.w - 1 + m && a.y < b.y + b.h - 1 + m && b.y < a.y + a.h - 1 + m;
const contains = (o, a) => a.x >= o.x - 1 && a.y >= o.y - 1 && a.x + a.w <= o.x + o.w + 1 && a.y + a.h <= o.y + o.h + 1;
const wallBox = (w, a, b, t = w.thick) => w.dir === 'h' ? { x: a, y: w.at - t / 2, w: b - a, h: t } : { x: w.at - t / 2, y: a, w: t, h: b - a };

/* ---------- 벽 ---------- */
const layerKind = name => /콘크리트/.test(name) ? 'concrete' : /벽돌/.test(name) ? 'brick' : /단열|EPS|글라스울|흡음/.test(name) ? 'insul' : null;
/** 외벽 레이어 띠. 외곽선을 따라 모서리에서 한 번만 겹치게 돌린 직사각형들(개구부 제외) → [{box, kind, t}] */
export function extLayerStrips(f, system, climate) {
  const L = systemLayers(system, climate), T = L.reduce((s, l) => s + l[1], 0), out = []; let o = T / 2;
  const bands = L.map(([name, t]) => { const b = { name, t, b: o, a: o - t, kind: layerKind(name) }; o -= t; return b; });
  for (const lp of f.loops) lp.forEach((p, i) => {
    const n = lp.length, q = lp[(i + 1) % n], pp = lp[(i + n - 1) % n], qq = lp[(i + 2) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!len) return;
    const dx = Math.sign(q[0] - p[0]), dy = Math.sign(q[1] - p[1]), nx = dy, ny = -dx, h = !!dx;
    const c0 = Math.sign((p[0] - pp[0]) * dy - (p[1] - pp[1]) * dx), c1 = Math.sign(dx * (qq[1] - q[1]) - dy * (qq[0] - q[0])); // +볼록 -오목
    const holes = f.walls.filter(w => w.ext && w.dir === (h ? 'h' : 'v') && w.at === (h ? p[1] : p[0])).flatMap(w => w.openings.map(op => { const c = h ? op.x : op.y, s = (c - (h ? p[0] : p[1])) * (h ? dx : dy); return [s - op.w / 2, s + op.w / 2]; })).filter(a => a[1] > 0 && a[0] < len).sort((a, b) => a[0] - b[0]);
    for (const b of bands) {
      let s = c0 > 0 ? -b.b : c0 < 0 ? b.a : 0; const end = len + (c1 > 0 ? b.a : c1 < 0 ? -b.b : 0);
      for (const [a, z] of [...holes, [end, end]]) { const e = Math.min(a, end);
        if (e - s > 1) { const P = (u, v) => [p[0] + dx * u + nx * v, p[1] + dy * u + ny * v], m = P(s, b.a), k = P(e, b.b); out.push({ ...b, box: { x: Math.min(m[0], k[0]), y: Math.min(m[1], k[1]), w: Math.abs(m[0] - k[0]), h: Math.abs(m[1] - k[1]) } }); }
        s = Math.max(s, z); }
    }
  });
  return out;
}
/** 잘린 벽 전체: 바탕 + 레이어 해칭 + 굵은 외곽선 */
export function drawWalls(f, system, V, climate) {
  const all = [], holes = [], ints = [];
  for (const w of f.walls) { const e = w.thick / 2; all.push(wallBox(w, w.a - e, w.b + e)); if (!w.ext) ints.push(wallBox(w, w.a, w.b));
    for (const o of w.openings) { const c = w.dir === 'h' ? o.x : o.y; holes.push(wallBox(w, Math.max(w.a, c - o.w / 2), Math.min(w.b, c + o.w / 2), w.thick + 2)); } }
  const P = ls => ls.map(l => l.map(p => [V.x(p[0]), V.y(p[1])])), out = P(outlineLoops(all, holes)); let s = loops(out, { fill: '#fff', stroke: 'none' });
  const strips = extLayerStrips(f, system, climate), exts = f.walls.filter(w => w.ext).map(w => wallBox(w, w.a - w.thick / 2, w.b + w.thick / 2));
  for (const b of strips) { const q = V.box(b.box), th = b.t * V.k; if (th < 0.3) continue;
    if (b.kind === 'concrete') s += rect(q.x, q.y, q.w, q.h, { fill: '#e4e4e1', stroke: 'none' }) + hatch(q, 'concrete', { gap: 1.8 });
    else if (b.kind === 'brick') s += hatch(q, 'brick', { gap: 0.9 }); else if (b.kind === 'insul') s += hatch(q, 'insul', { gap: Math.min(1.6, Math.max(0.5, th * 0.5)), color: '#777', w: 0.08 });
    s += rect(q.x, q.y, q.w, q.h, { w: th > 1.5 ? LW.thin : LW.hair }); }
  const ik = layerKind(SYSTEMS[system].int.reduce((m, l) => l[1] > m[1] ? l : m)[0]);
  for (const r of unionRects(ints, [...exts, ...holes])) { const q = V.box(r); s += ik === 'concrete' ? rect(q.x, q.y, q.w, q.h, { fill: '#e4e4e1', stroke: 'none' }) + hatch(q, 'concrete', { gap: 1.8 }) : ik === 'brick' ? hatch(q, 'brick', { gap: 0.9 }) : rect(q.x, q.y, q.w, q.h, { fill: '#e6e6e3', stroke: 'none' }); }
  return s + loops(out, { w: LW.cut });
}

/* ---------- 창호 ---------- */
const OUTER = { N: -1, W: -1, S: 1, E: 1 };
/** 문이 열리는 쪽(v:+남/동, -북/서)과 경첩 위치(h:-1 시작쪽, 1 끝쪽). 외기 문은 밖으로, 방문은 방 안으로. flip 1=경첩 반대, 2=여는 쪽 반대 */
export function doorSwing(o, w, f) {
  const z = swing(f, w, o); let v = w.ext ? OUTER[w.face] * (Number(o.flip) & 2 ? -1 : 1) : z.into ? 1 : -1; // 방문 여는 쪽·경첩은 설비도와 같은 규칙
  let h = z.hingeA ? -1 : 1;
  if (isSlide(o.style) && !w.ext) { const hz = w.dir === 'h', c = hz ? o.x : o.y, side = q => { const r = f.rooms.find(t => t.id === w.rooms[q > 0 ? 1 : 0]); return r ? [c - (hz ? r.x : r.y), (hz ? r.x + r.w : r.y + r.h) - c] : null; };
    let s = side(v), alt = side(-v); const need = o.w * 1.12 + 60; if (s && alt && Math.max(...s) < need && Math.max(...alt) >= need) { v = -v; s = alt; } // 방 안 벽이 짧으면 반대쪽 벽에 문짝을 단다
    if (s) { h = s[1] >= s[0] ? -1 : 1; if (Number(o.flip) & 1 && s[h < 0 ? 0 : 1] >= need) h = -h; } } // 미닫이는 벽이 넓은 쪽으로 민다
  return { v, h, into: w.rooms[v > 0 ? 1 : 0] };
}
const isSlide = s => /미닫이|미서기|슬라이딩|포켓|연동|중문/.test(s || '');
export function drawOpening(o, w, f, V, tag) {
  const hz = w.dir === 'h', c = hz ? o.x : o.y, T = w.thick, W = o.w, k = V.k;
  const P = (u, v) => hz ? [V.x(c + u), V.y(w.at + v)] : [V.x(w.at + v), V.y(c + u)];
  const L = (u1, v1, u2, v2, q) => line(...P(u1, v1), ...P(u2, v2), q), R = (u1, v1, u2, v2, q) => { const a = P(u1, v1), b = P(u2, v2); return rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), q); };
  let s = '';
  if (o.kind === 'open') return L(-W / 2, -T / 2, W / 2, -T / 2, { w: LW.hair, dash: 'hidden' }) + L(-W / 2, T / 2, W / 2, T / 2, { w: LW.hair, dash: 'hidden' });
  if (o.kind === 'window') {
    const J = 55, D = Math.min(140, T - 40), z = 32; // 틀 폭·깊이
    s += L(-W / 2, -T / 2, W / 2, -T / 2, { w: LW.thin }) + L(-W / 2, T / 2, W / 2, T / 2, { w: LW.thin });
    s += R(-W / 2, -D / 2, W / 2, D / 2, { w: LW.thin, fill: '#fff' }) + R(-W / 2, -D / 2, -W / 2 + J, D / 2, { w: LW.thin, fill: '#fff' }) + R(W / 2 - J, -D / 2, W / 2, D / 2, { w: LW.thin, fill: '#fff' });
    const a = -W / 2 + J, b = W / 2 - J;
    if (isSlide(o.style)) { const n = W >= 3600 ? 4 : 2, m = (b - a) / n; for (let i = 0; i < n; i++) { const v = (i % 2 ? 1 : -1) * (n === 4 && i > 1 ? -1 : 1) * z; s += R(a + i * m - (i ? 25 : 0), v - 20, a + (i + 1) * m + (i < n - 1 ? 25 : 0), v + 20, { w: LW.thin, fill: '#fff' }); } }
    else { s += L(a, -14, b, -14, { w: LW.thin }) + L(a, 14, b, 14, { w: LW.thin });
      if (!/고정|픽스|FIX/i.test(o.style)) { const q = OUTER[w.face] || 1, y = q * (T / 2 + 170); s += L(a, q * 20, a + (b - a) * .08, y, { w: LW.hair, dash: 'hidden' }) + L(b, q * 20, b - (b - a) * .08, y, { w: LW.hair, dash: 'hidden' }) + L(a + (b - a) * .08, y, b - (b - a) * .08, y, { w: LW.hair, dash: 'hidden' }); } }
  } else {
    const { v, h } = doorSwing(o, w, f), J = 40;
    s += R(-W / 2, -T / 2, -W / 2 + J, T / 2, { w: LW.thin, fill: '#fff' }) + R(W / 2 - J, -T / 2, W / 2, T / 2, { w: LW.thin, fill: '#fff' });
    if (w.ext || /중문|유리문/.test(o.style)) s += L(-W / 2, -T / 2, W / 2, -T / 2, { w: LW.hair }) + L(-W / 2, T / 2, W / 2, T / 2, { w: LW.hair }); // 문턱·바닥 경계
    if (isSlide(o.style)) {
      if (/중문|연동/.test(o.style)) { const m = (W - 2 * J) / 3; for (let i = 0; i < 3; i++) s += R(-W / 2 + J + i * m - (i ? 20 : 0), -48 + i * 34, -W / 2 + J + (i + 1) * m, -20 + i * 34, { w: LW.thin, fill: '#fff' }); }
      else { const y = v * (T / 2 + 25), x = h < 0 ? W * 0.62 : -W * 0.62; s += R(x - W / 2, y - 18, x + W / 2, y + 18, { w: LW.thin, fill: '#fff' }) + L(-W / 2, y, W / 2, y, { w: LW.hair, dash: 'hidden' }); }
    } else {
      const leaf = (hx, len, d) => { const y = v * T / 2, p = P(hx, y + v * len), q = P(hx + d * len, y), sw = ((hz ? 1 : -1) * d * v > 0) ? 0 : 1; return poly([P(hx, y), P(hx + d * 38, y), P(hx + d * 38, y + v * len), P(hx, y + v * len)], { w: LW.main, fill: '#fff' }) + path(`M${p[0].toFixed(3)} ${p[1].toFixed(3)}A${len * k} ${len * k} 0 0 ${sw} ${q[0].toFixed(3)} ${q[1].toFixed(3)}`, { w: LW.hair }); };
      const cw = W - 2 * J; s += /양개|양여닫이/.test(o.style) || (o.style === '유리문' && W >= 1500) ? leaf(-W / 2 + J, cw / 2, 1) + leaf(W / 2 - J, cw / 2, -1) : leaf(h * (W / 2 - J), cw, -h);
    }
  }
  if (tag) { const p = tagPos(o, w, f, V); s += circle(p[0], p[1], 2.1, { w: LW.thin, fill: '#fff' }) + text(p[0], p[1], tag, { size: tag.length > 2 ? 1.6 : 1.9, mid: true }); }
  return s;
}
/** 벽 옆으로 비켜나는 미닫이 문짝이 차지하는 자리(집 좌표). 해당 없으면 null */
export function slideLeaf(o, w, f) {
  if (o.kind !== 'door' || !isSlide(o.style) || /중문|연동/.test(o.style)) return null; const { v, h } = doorSwing(o, w, f), hz = w.dir === 'h', c = (hz ? o.x : o.y) - h * o.w * .62, a = w.at + v * (w.thick / 2 + 25);
  return hz ? { x: c - o.w / 2, y: a - 40, w: o.w, h: 80 } : { x: a - 40, y: c - o.w / 2, w: 80, h: o.w };
}
/** 창호 번호 풍선 위치(종이 mm): 외벽은 바깥쪽, 안쪽 문은 여는 반대쪽 */
export function tagPos(o, w, f, V) {
  const out = w.ext ? OUTER[w.face] : -doorSwing(o, w, f).v, dist = w.thick / 2 * V.k + (w.ext ? 3.6 : 2.6), hz = w.dir === 'h', c = hz ? o.x : o.y, side = w.ext && o.kind === 'door' ? (o.w / 2 * V.k + 3) * -doorSwing(o, w, f).h : 0;
  return hz ? [V.x(c) + side, V.y(w.at) + out * dist] : [V.x(w.at) + out * dist, V.y(c) + side];
}

/* ---------- 가구·기구 자동 배치 ---------- */
/** 방 안쪽(벽 안목) 직사각형 */
export function innerRect(r, f) {
  const t = side => { const hz = side === 'N' || side === 'S', at = side === 'N' ? r.y : side === 'S' ? r.y + r.h : side === 'W' ? r.x : r.x + r.w, w = f.walls.filter(w => w.dir === (hz ? 'h' : 'v') && w.at === at && w.rooms.includes(r.id)); return w.length ? Math.max(...w.map(q => q.thick)) / 2 : 0; };
  const n = t('N'), s = t('S'), w = t('W'), e = t('E'); return { x: r.x + w, y: r.y + n, w: r.w - w - e, h: r.h - n - s };
}
class Room {
  constructor(r, f) {
    this.r = r; this.I = innerRect(r, f); this.items = []; this.block = []; this.wins = { N: [], S: [], W: [], E: [] }; const I = this.I;
    for (const w of f.walls) if (w.rooms.includes(r.id)) { const side = w.dir === 'h' ? (w.rooms[0] === r.id ? 'S' : 'N') : (w.rooms[0] === r.id ? 'E' : 'W');
      for (const o of w.openings) { const c = w.dir === 'h' ? o.x - I.x : o.y - I.y, a = c - o.w / 2, b = c + o.w / 2;
        if (o.kind === 'window') { this.wins[side].push({ a, b, sill: o.sill, c }); continue; }
        const inn = o.kind === 'door' && !isSlide(o.style) && doorSwing(o, w, f).into === r.id && !w.ext, d = o.kind === 'open' ? 600 : inn ? o.w + 30 : 650; this.block.push({ ...this.at(side, a - 40, 0, b - a + 80, d), swing: inn }); } }
  }
  len(s) { return s === 'N' || s === 'S' ? this.I.w : this.I.h; }
  /** 벽 s에 붙은 사각형: u=벽 따라, v=벽에서 떨어진 거리 */
  at(s, u, v, w, d) { const I = this.I; return s === 'N' ? { x: I.x + u, y: I.y + v, w, h: d } : s === 'S' ? { x: I.x + u, y: I.y + I.h - v - d, w, h: d } : s === 'W' ? { x: I.x + v, y: I.y + u, w: d, h: w } : { x: I.x + I.w - v - d, y: I.y + u, w: d, h: w }; }
  ok(b, side, u, w, height, front) { return contains(this.I, b) && !this.block.some(q => hit(b, q)) && !this.items.some(q => hit(b, q.box)) && !(this.wins[side] || []).some(q => q.sill < height && q.a < u + w && q.b > u) && (!front || (contains(this.I, front) && !this.items.some(q => q.solid && hit(front, q.box)))); }
  /** 놓을 자리를 찾아 넣는다. pref: start|end|mid|숫자(가운데 위치) */
  put(kind, w, d, { sides = 'NEWS', height = 800, front = 0, pref = 'start', solid = true, draw = true } = {}) {
    for (const s of sides) { const L = this.len(s); if (w > L + 1) continue; const us = []; for (let u = 0; u < L - w; u += 50) us.push(u); us.push(L - w);
      const goal = pref === 'start' ? 0 : pref === 'end' ? L - w : pref === 'mid' ? (L - w) / 2 : pref - w / 2; us.sort((a, b) => Math.abs(a - goal) - Math.abs(b - goal));
      for (const u of us) { const box = this.at(s, u, 0, w, d); if (!this.ok(box, s, u, w, height, front && this.at(s, u, d, w, front))) continue; const it = { kind, side: s, u, w, d, box, solid, draw }; this.items.push(it); return it; } }
    return null;
  }
  /** 문·개구부가 없는 벽 구간 [{a,b}] */
  runs(s, height, d = 600) { const L = this.len(s), cut = []; for (let u = 0; u < L; u += 50) { const w = Math.min(50, L - u); if (!this.ok(this.at(s, u, 0, w, d), s, u, w, height)) cut.push(u); }
    const out = []; let a = 0; for (const c of [...cut, L]) { if (c - a > 1) out.push({ a, b: c }); a = c + 50; } return out; }
  free(w, h, gap = 0) { // 벽에서 떨어진 자유 배치(식탁). 가운데서 가까운 곳
    const I = this.I; let best = null; for (let x = I.x; x <= I.x + I.w - w; x += 100) for (let y = I.y; y <= I.y + I.h - h; y += 100) { const b = { x, y, w, h }, g = { x: x - gap, y: y - gap, w: w + 2 * gap, h: h + 2 * gap }; if (this.block.some(q => hit(b, q)) || this.items.some(q => hit(g, q.box))) continue; const c = Math.hypot(x + w / 2 - I.x - I.w / 2, y + h / 2 - I.y - I.h / 2); if (!best || c < best.c) best = { b, c }; } return best?.b; }
}
/** 방 하나의 기구·가구 배치 → Room(items 포함). 설비도 등에서도 쓸 수 있게 공개 */
export function furnish(r, f, project) {
  const q = new Room(r, f), byLen = [...'NEWS'].sort((a, b) => q.len(b) - q.len(a)), nodoor = [...'NEWS'].sort((a, b) => q.block.filter(k => hit(k, q.at(a, 0, 0, q.len(a), 100))).length - q.block.filter(k => hit(k, q.at(b, 0, 0, q.len(b), 100))).length);
  const cheapest = (sides, h, d) => { let b = null; for (const s of sides) for (const run of q.runs(s, h, d)) { const L = run.b - run.a; if (!b || L > b.L) b = { s, L, ...run }; } return b; };
  switch (r.type) {
    case 'bath': case 'kitchen': case 'utility': case 'boiler': {
      const fx = fixturesOf(f).filter(x => x.room.id === r.id), I = q.I, to = (x, kind, more) => { const hz = x.side === 'N' || x.side === 'S', u = (hz ? x.x - I.x : x.y - I.y) - x.w / 2; q.items.push({ kind, side: x.side, u, w: x.w, d: x.h, box: q.at(x.side, u, 0, x.w, x.h), solid: true, draw: true, ...more }); return u; };
      const skip = r.type === 'utility' && f.rooms.some(k => k.type === 'boiler'), NAME = { wc: 'toilet', basin: 'basin', shower: 'shower', wash: 'washer', boiler: 'boilerUnit', fridge: 'fridge' };
      for (const x of fx) if (NAME[x.type] && !(x.type === 'boiler' && (skip || !/보일러/.test(project.house.finishes.heating || '')))) to(x, NAME[x.type]);
      const sk = fx.find(x => x.type === 'sink'); if (r.type === 'kitchen' && sk) { // 조리대: 싱크에서 양쪽으로 문·냉장고·모서리 전까지
        const hz = sk.side === 'N' || sk.side === 'S', c = hz ? sk.x - I.x : sk.y - I.y, ck = fx.find(x => x.type === 'cook'), run = q.runs(sk.side, 850).find(a => a.a <= c && a.b >= c) || { a: c - 400, b: c + 400 }, fr = q.items.find(i => i.kind === 'fridge');
        let a = Math.max(run.a, c - 2700), b = Math.min(run.b, c + 2700); if (fr) { if (fr.u + fr.w <= c) a = Math.max(a, fr.u + fr.w); else b = Math.min(b, fr.u); }
        q.items.push({ kind: 'counter', side: sk.side, u: a, w: b - a, d: 600, box: q.at(sk.side, a, 0, b - a, 600), solid: true, draw: true, sink: c - a, cook: ck ? (hz ? ck.x - I.x : ck.y - I.y) - a : null }); }
      if (r.type === 'kitchen') for (const [w, h, n] of [[1800, 1700, 3], [1400, 1700, 2]]) { const b = q.free(w, h, 350); if (b) { q.items.push({ kind: 'table', box: b, n, solid: false, draw: true }); break; } }
      break; }
    case 'entry': { const c = cheapest('NEWS', 2100, 380); if (c && c.L >= 600) q.items.push({ kind: 'shoe', side: c.s, u: c.a, w: Math.min(c.L, 2100), d: 380, box: q.at(c.s, c.a, 0, Math.min(c.L, 2100), 380), solid: true, draw: true }); break; }
    case 'dress': case 'storage': { const d = r.type === 'dress' ? 580 : 400, c = cheapest(byLen, 2100, d); if (c && c.L >= 600) q.items.push({ kind: r.type === 'dress' ? 'hanger' : 'shelf', side: c.s, u: c.a, w: c.L, d, box: q.at(c.s, c.a, 0, c.L, d), solid: true, draw: true }); break; }
    case 'master': case 'bed': { const big = r.type === 'master' && r.area > 11, w = big ? 1600 : r.area > 7 ? 1200 : 1000; q.put('bed', w, 2000, { sides: nodoor, height: 1000, pref: big ? 'mid' : 'end', front: 0, solid: true }); break; }
    case 'study': q.put('desk', 1400, 700, { sides: byLen, height: 750, pref: 'mid' }); break;
    case 'shop': { const back = q.wins.S.length || q.block.length ? nodoor : byLen; // 카운터는 안쪽 벽, 진열장은 옆벽, 탁자는 가운데
      q.put('bar', Math.min(2400, q.I.w * .5), 650, { sides: back, height: 1100, pref: 'end', front: 700 }); for (const s of nodoor) { if (q.put('showcase', Math.min(2000, q.len(s) * .4), 450, { sides: s, height: 1500, pref: 'mid' })) break; }
      for (let i = 0; i < Math.min(6, Math.max(1, Math.floor(r.area / 11))); i++) { const b = q.free(1700, 750, 450); if (!b) break; q.items.push({ kind: 'cafe', side: 'N', u: b.x - q.I.x, w: b.w, d: b.h, box: b, solid: false, draw: true }); } break; }
    case 'office': { for (let i = 0; i < Math.min(8, Math.max(1, Math.floor(r.area / 8))); i++) { const b = q.free(1400, 1300, 350); if (!b) break; q.items.push({ kind: 'work', side: 'N', u: b.x - q.I.x, w: b.w, d: b.h, box: b, solid: false, draw: true }); } q.put('shelf', 1800, 400, { sides: nodoor, height: 1800, pref: 'end' }); break; }
    case 'living': { const so = q.put('sofa', 2400, 900, { sides: nodoor, height: 800, pref: 'mid' }) || q.put('sofa', 1800, 850, { sides: nodoor, height: 800, pref: 'mid' }); if (so) q.put('tv', 1800, 400, { sides: { N: 'S', S: 'N', E: 'W', W: 'E' }[so.side], height: 1200, pref: 'mid' }); break; }
  }
  return q;
}
/** 배치된 기구를 그린다. 위생·주방(고정)은 검정 가는 선, 이동 가구는 회색 */
export function drawItem(it, V) {
  if (!it.draw) return ''; const B = V.box(it.box), S = { w: LW.thin, fill: '#fff' }, G = { w: LW.hair, color: '#8a8a8a', fill: '#fff' }, k = V.k, s = it.side;
  const P = (u, v) => s === 'N' ? [B.x + u * k, B.y + v * k] : s === 'S' ? [B.x + u * k, B.y + B.h - v * k] : s === 'W' ? [B.x + v * k, B.y + u * k] : [B.x + B.w - v * k, B.y + u * k];
  const R = (u, v, w, d, o) => { const a = P(u, v), b = P(u + w, v + d); return rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), o); };
  const E = (u, v, ru, rv, o) => { const c = P(u, v), hz = s === 'N' || s === 'S'; return `<ellipse cx="${c[0].toFixed(3)}" cy="${c[1].toFixed(3)}" rx="${((hz ? ru : rv) * k).toFixed(3)}" ry="${((hz ? rv : ru) * k).toFixed(3)}" fill="${o.fill || 'none'}" stroke="${o.color || '#000'}" stroke-width="${o.w}"/>`; };
  const L = (a, b, c, d, o) => line(...P(a, b), ...P(c, d), o), rx = o => ({ ...o, rx: 60 * k }), T = (str, o = {}) => text(B.x + B.w / 2, B.y + B.h / 2, str, { size: Math.min(1.8, Math.max(B.w, B.h) * 0.9 / textW(str, 1)), mid: true, rot: B.h > B.w * 1.2 ? -90 : 0, fill: '#444', ...o }), w = it.w, d = it.d;
  switch (it.kind) {
    case 'toilet': return R(20, 0, w - 40, 190, S) + E(w / 2, 440, w / 2 - 15, 250, S) + E(w / 2, 440, w / 2 - 70, 180, { w: LW.hair });
    case 'basin': return R(0, 0, w, d, S) + E(w / 2, d / 2 + 20, Math.min(230, w / 2 - 50), d / 2 - 80, S) + circle(...P(w / 2, 60), 0.35, { w: LW.hair });
    case 'shower': return R(0, 0, w, d, { ...S, dash: 'hidden' }) + L(0, 0, w, d, { w: LW.hair }) + L(w, 0, 0, d, { w: LW.hair }) + circle(...P(w / 2, d / 2), 0.7, S);
    case 'fridge': return R(0, 0, w, d, S) + L(0, d - 70, w, d - 70, { w: LW.hair }) + T('냉장고');
    case 'counter': { let q = R(0, 0, w, d, S); q += R(it.sink - 380, 90, 760, 420, rx(S)) + R(it.sink - 340, 130, 680, 340, rx({ w: LW.hair })) + circle(...P(it.sink, 70), 0.35, { w: LW.hair }); if (it.cook != null) q += R(it.cook - 290, 60, 580, 480, S) + [[-140, 180], [140, 180], [0, 400]].map(c => circle(...P(it.cook + c[0], c[1]), 95 * k, { w: LW.hair })).join(''); return q; }
    case 'table': { const b = it.box, X = V.x, Y = V.y, n = it.n, tw = b.w - 100, th = b.h - 900; let q = ''; for (let i = 0; i < n; i++) for (const e of [0, 1]) q += rect(X(b.x + 50 + tw * (i + .5) / n - 210), Y(e ? b.y + b.h - 440 : b.y + 10), 420 * k, 430 * k, rx(G)); return q + rect(X(b.x + 50), Y(b.y + 450), tw * k, th * k, G); }
    case 'washer': return R(0, 0, w, d, S) + E(w / 2, d / 2, 230, 230, { w: LW.hair }) + T('세탁');
    case 'boilerUnit': return R(0, 0, w, d, S) + T('보일러', { rot: 0 });
    case 'shoe': return R(0, 0, w, d, S) + L(0, 0, w, d, { w: LW.hair }) + T('신발장', { bg: true });
    case 'shelf': return R(0, 0, w, d, G) + L(0, d, w, 0, { w: LW.hair, color: '#8a8a8a' });
    case 'hanger': { let q = R(0, 0, w, d, G) + L(0, d / 2, w, d / 2, { w: LW.hair, color: '#8a8a8a' }); for (let u = 120; u < w - 60; u += 160) q += L(u - 30, 90, u + 30, d - 90, { w: LW.hair, color: '#8a8a8a' }); return q; }
    case 'bed': return R(0, 0, w, d, G) + R(80, 80, w / 2 - 120, 380, rx(G)) + R(w / 2 + 40, 80, w / 2 - 120, 380, rx(G)) + L(0, 620, w, 620, G);
    case 'desk': return R(0, 0, w, d, G) + R(w / 2 - 220, d + 40, 440, 420, rx(G));
    case 'bar': return R(0, 0, w, d, S) + R(60, d - 260, w - 120, 200, { w: LW.hair }) + T('카운터', { bg: true });
    case 'showcase': return R(0, 0, w, d, G) + [1, 2, 3].map(i => L(w * i / 4, 0, w * i / 4, d, { w: LW.hair, color: '#8a8a8a' })).join('') + T('진열장', { bg: true });
    case 'cafe': return R(500, 25, 700, 700, G) + R(20, 165, 420, 420, rx(G)) + R(w - 440, 165, 420, 420, rx(G));
    case 'work': return R(0, 0, w, 700, G) + R(w / 2 - 300, 60, 600, 140, G) + R(w / 2 - 240, 760, 480, 480, rx(G));
    case 'sofa': return R(0, 0, w, d, rx(G)) + R(150, 220, w - 300, d - 220, G) + L(w / 2, 220, w / 2, d, G);
    case 'tv': return R(0, 0, w, d, G) + R(w / 2 - 600, 60, 1200, 60, G);
  }
  return '';
}

/* ---------- 계단 ---------- */
/** 계단 칸에 들어갈 단수 계산. rise ≤ 180 목표, 디딤 폭은 방 길이에 맞춘다 → {n, rise, tread, turn} */
export function stairSpec(room, inner, height) {
  const n = Math.ceil(height / 180), long = Math.max(inner.w, inner.h), short = Math.min(inner.w, inner.h), turn = short >= 1500 && long < (n - 1) * 260 + 800;
  const tread = turn ? Math.min(280, (long - short / 2) / (Math.ceil(n / 2) - 1)) : Math.min(280, long / (n - 1)); return { n, rise: height / n, tread, turn };
}
export function drawStairs(room, f, V, { down, height }) {
  const I = innerRect(room, f), sp = stairSpec(room, I, height), vert = I.h >= I.w, L = vert ? I.h : I.w, W = vert ? I.w : I.h, o = { w: LW.thin };
  const P = (u, v) => vert ? [V.x(I.x + v), V.y(I.y + I.h - u)] : [V.x(I.x + u), V.y(I.y + v)], ln = (a, b, c, d, q = o) => line(...P(a, b), ...P(c, d), q); let s = '';
  const arrow = pts => { const e = pts[pts.length - 1], b = pts[pts.length - 2], a = Math.atan2(e[1] - b[1], e[0] - b[0]), h = q => [e[0] - 2.2 * Math.cos(a + q), e[1] - 2.2 * Math.sin(a + q)]; return poly(pts, { close: false, w: LW.thin }) + poly([e, h(.35), h(-.35)], { fill: '#000', w: LW.hair }) + circle(...pts[0], 0.6, { w: LW.thin, fill: '#fff' }); };
  if (sp.turn) { const m = Math.ceil(sp.n / 2) - 1, m2 = sp.n - 2 - m, st = L - W / 2 - m * sp.tread;
    for (let i = 0; i <= m; i++) s += ln(st + i * sp.tread, 0, st + i * sp.tread, W / 2 - 50); for (let i = 0; i <= m2; i++) s += ln(L - W / 2 - i * sp.tread, W / 2 + 50, L - W / 2 - i * sp.tread, W);
    s += ln(L - W / 2, 0, L - W / 2, W) + ln(st, W / 2 - 50, L - W / 2, W / 2 - 50) + ln(st, W / 2 + 50, L - W / 2, W / 2 + 50); const pts = [P(st - 150, W / 4), P(L - W / 4, W / 4), P(L - W / 4, W * .75), P(L - W / 2 - m2 * sp.tread, W * .75)]; s += arrow(down ? pts.reverse() : pts);
  } else { const T = (sp.n - 1) * sp.tread, st = Math.max(0, L - T); for (let i = 0; i < sp.n; i++) s += ln(st + i * sp.tread, 0, st + i * sp.tread, W); const pts = [P(st + 100, W / 2), P(L - 150, W / 2)]; s += arrow(down ? pts.reverse() : pts); }
  if (!down) { const a = P(L * .5, 0), b = P(L * .5 + 250, W), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; s += line(...a, ...b, { w: 1.4, color: '#fff' }) + poly([a, [m[0] - (vert ? 1 : 0.6), m[1] - (vert ? 0.6 : 1)], [m[0] + (vert ? 1 : 0.6), m[1] + (vert ? 0.6 : 1)], b], { close: false, w: LW.thin }); }
  const m2 = sp.n - 2 - (Math.ceil(sp.n / 2) - 1), tp = sp.turn ? (down ? P(L - W / 2 - (m2 - 1.5) * sp.tread, W * .75) : P(L - W / 2 - (Math.ceil(sp.n / 2) - 2.5) * sp.tread, W / 4)) : P(down ? L - 700 : Math.max(0, L - (sp.n - 1) * sp.tread) + 650, W / 2);
  s += text(tp[0], tp[1], down ? 'DN' : 'UP', { size: 2.4, bold: true, mid: true, bg: true });
  return { svg: s, spec: sp };
}
/** 엘리베이터: X 친 카와 안쪽 문, 양옆 가이드 레일, 뒤쪽 균형추 */
export function drawLift(room, f, V) {
  const I = innerRect(room, f), side = liftDoors(f, room)[0]?.side || 'S', c = carBox({ I, side }), b = V.box(c), ns = side === 'N' || side === 'S', o = { w: LW.thin }, R = a => { const q = V.box(a); return rect(q.x, q.y, q.w, q.h, { w: LW.thin, fill: '#fff' }); };
  let s = rect(b.x, b.y, b.w, b.h, { w: LW.main, fill: '#fff' }) + line(b.x, b.y, b.x + b.w, b.y + b.h, o) + line(b.x + b.w, b.y, b.x, b.y + b.h, o);
  const dw = Math.min(800, (ns ? c.w : c.h) - 80), gate = 45, far = ns ? I.h - c.h - 90 : I.w - c.w - 90; // 카 문
  s += ns ? R({ x: c.x + (c.w - dw) / 2, y: side === 'N' ? c.y : c.y + c.h - gate, w: dw, h: gate }) : R({ x: side === 'W' ? c.x : c.x + c.w - gate, y: c.y + (c.h - dw) / 2, w: gate, h: dw });
  for (const e of [0, 1]) s += ns ? R({ x: e ? c.x + c.w + 12 : c.x - 72, y: c.y + c.h / 2 - 35, w: 60, h: 70 }) : R({ x: c.x + c.w / 2 - 35, y: e ? c.y + c.h + 12 : c.y - 72, w: 70, h: 60 });
  if (far > 170) s += ns ? R({ x: c.x + c.w * .15, y: side === 'N' ? c.y + c.h + 40 : c.y - 140, w: c.w * .7, h: 100 }) : R({ x: side === 'W' ? c.x + c.w + 40 : c.x - 140, y: c.y + c.h * .15, w: 100, h: c.h * .7 });
  return s;
}
export const isWet = r => !!ROOM_TYPES[r.type]?.wet;
