// 기하 바구니: 재질·층·부위별로 삼각형을 모아 메시 수를 줄인다. 좌표는 three 기준 미터(x=동, y=위, z=남).
import * as THREE from 'three';

export class Geo {
  constructor(own) { this.p = []; this.n = []; this.t = []; this.own = own; this.k = null; this.cuts = [[0, null]]; }
  /** 지금 짓는 벽 이름(own.key)이 바뀐 자리를 적어 둔다 */
  mark() { const k = this.own?.key ?? null; if (k !== this.k) this.cuts.push([this.p.length / 3, this.k = k]); }
  get empty() { return !this.p.length; }
  tri(a, b, c, n, ua, ub, uc) { this.mark(); this.p.push(...a, ...b, ...c); if (n.length === 9) this.n.push(...n); else this.n.push(...n, ...n, ...n); this.t.push(...ua, ...ub, ...uc); }
  /** 볼록 다각형. n 방향에서 보아 반시계가 되도록 순서를 스스로 맞춘다. uv=[u,v] 배열(없으면 방향에 맞춰 미터 좌표) */
  face(pts, n, uv) {
    const e = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let s = 0; for (let i = 1; i < pts.length - 1; i++) { const c = cr(e(pts[0], pts[i]), e(pts[0], pts[i + 1])); s += c[0] * n[0] + c[1] * n[1] + c[2] * n[2]; }
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]); uv ||= pts.map(p => ay > ax && ay > az ? [p[0], -p[2]] : ax > az ? [p[2], p[1]] : [p[0], p[1]]);
    for (let i = 1; i < pts.length - 1; i++) { const [j, k] = s < 0 ? [i + 1, i] : [i, i + 1]; this.tri(pts[0], pts[j], pts[k], n, uv[0], uv[j], uv[k]); }
  }
  /** 축에 나란한 상자. skip: 안 그릴 면 문자열('+x-x+y-y+z-z') */
  box(x0, y0, z0, x1, y1, z1, skip = '') {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5 || z1 - z0 < 1e-5) return; const F = (k, pts, n) => { if (!skip.includes(k)) this.face(pts, n); };
    F('+x', [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0]); F('-x', [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    F('+y', [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0]); F('-y', [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
    F('+z', [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]); F('-z', [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [0, 0, -1]);
  }
  /** 기울어진 각재: 밑면 중심선 a→b, 폭 w(수평), 높이 h(수직) */
  beam(a, b, w, h) {
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, ox = -dz / L * w / 2, oz = dx / L * w / 2, up = [0, h, 0], V = (p, s, u) => [p[0] + ox * s, p[1] + (u ? h : 0), p[2] + oz * s];
    const side = [ox / (w / 2), 0, oz / (w / 2)], sl = (b[1] - a[1]) / L, q = Math.hypot(1, sl), top = [-dx / L * sl / q, 1 / q, -dz / L * sl / q], neg = v => v.map(c => -c), len = Math.hypot(dx, b[1] - a[1], dz);
    const uv = [[0, 0], [len, 0], [len, h], [0, h]], uw = [[0, 0], [len, 0], [len, w], [0, w]]; void up;
    this.face([V(a, 1, 0), V(b, 1, 0), V(b, 1, 1), V(a, 1, 1)], side, uv); this.face([V(a, -1, 0), V(b, -1, 0), V(b, -1, 1), V(a, -1, 1)], neg(side), uv);
    this.face([V(a, -1, 1), V(b, -1, 1), V(b, 1, 1), V(a, 1, 1)], top, uw); this.face([V(a, -1, 0), V(b, -1, 0), V(b, 1, 0), V(a, 1, 0)], neg(top), uw);
    const e = [dx / L, 0, dz / L]; this.face([V(b, -1, 0), V(b, 1, 0), V(b, 1, 1), V(b, -1, 1)], e); this.face([V(a, -1, 0), V(a, 1, 0), V(a, 1, 1), V(a, -1, 1)], neg(e));
  }
  /** three 기하를 붙인다(이동·회전 행렬 적용) */
  add(g, m) {
    this.mark(); const q = g.index ? g.toNonIndexed() : g; if (m) q.applyMatrix4(m); const push = (a, b) => { for (let i = 0; i < b.length; i++) a.push(b[i]); };
    push(this.p, q.attributes.position.array); push(this.n, q.attributes.normal.array); push(this.t, q.attributes.uv.array); if (q !== g) q.dispose(); g.dispose();
  }
  cyl(x, y0, z, y1, r0, r1 = r0, seg = 16) { this.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, seg), new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, z)); }
  /** 두 점을 잇는 둥근 봉 */
  rod(a, b, r, seg = 8) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); if (L < 1e-4) return;
    this.add(new THREE.CylinderGeometry(r, r, L, seg), new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); }
  ball(x, y, z, rx, ry = rx, rz = rx, seg = 14) { const g = new THREE.SphereGeometry(1, seg, Math.ceil(seg * .7)); this.add(g, new THREE.Matrix4().makeScale(rx, ry, rz).setPosition(x, y, z)); }
  /** 모서리 둥근 상자(쿠션·변기·차체) */
  soft(x0, y0, z0, x1, y1, z1, r = .05, seg = 2) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (z0 > z1) [z0, z1] = [z1, z0]; const w = x1 - x0, h = y1 - y0, d = z1 - z0; r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001); const s = seg * 2 + 1;
    let g = new THREE.BoxGeometry(1, 1, 1, s, s, s).toNonIndexed(); const P = g.attributes.position, N = g.attributes.normal, H = [w / 2 - r, h / 2 - r, d / 2 - r], v = new THREE.Vector3();
    const f = c => { const k = Math.round((c + .5) * s), a = k <= seg ? k / seg - 1 : k > seg ? (k - seg - 1) / seg : 0; return [k <= seg ? -1 : 1, a]; }; // 바깥 칸만 둥글게
    for (let i = 0; i < P.count; i++) { const c = [P.getX(i), P.getY(i), P.getZ(i)].map(f); v.set(c[0][1], c[1][1], c[2][1]).normalize(); if (!v.lengthSq()) v.set(N.getX(i), N.getY(i), N.getZ(i)); P.setXYZ(i, c[0][0] * H[0] + v.x * r, c[1][0] * H[1] + v.y * r, c[2][0] * H[2] + v.z * r); N.setXYZ(i, v.x, v.y, v.z); }
    this.add(g, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  }
  /** 평면 다각형 [x,z]를 아래·위 높이 함수 사이로 세운 닫힌 덩어리 */
  prism(poly, bot, top) {
    const B = poly.map(p => [p[0], bot(...p), p[1]]), T = poly.map(p => [p[0], top(...p), p[1]]), N = (a, b, c, s) => { const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize(); return (v.y * s < 0 ? v.negate() : v).toArray(); };
    this.face(T, N(T[0], T[1], T[2], 1)); this.face(B, N(B[0], B[1], B[2], -1)); const c = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0]);
    poly.forEach((p, i) => { const j = (i + 1) % poly.length, q = poly[j], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let n = [(q[1] - p[1]) / L, 0, -(q[0] - p[0]) / L]; if (n[0] * (p[0] - c[0]) + n[2] * (p[1] - c[1]) < 0) n = n.map(v => -v); this.face([B[i], B[j], T[j], T[i]], n); });
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); return g; }
}

/* ---------- 시공 단계 ---------- */
export const ST = { found: 0, frame: 1, roofframe: 2, sheath: 3, wrap: 4, window: 5, insul: 6, clad: 7, roofing: 8, interior: 9, done: 10 }, LAST = 10;
/** 단계별 재질표. S([3,'osb'],[4,'wrap'],[7,'ext']) → 단계마다 재질 이름 또는 null. [9,null]이면 그때부터 사라짐 */
export const S = (...steps) => { const out = []; let cur = null; for (let i = 0; i <= LAST; i++) { const s = steps.find(q => q[0] === i); if (s) cur = s[1]; out.push(cur); } return out; };
/** 부위별 바구니 모음 */
export class Parts {
  constructor(walls) { this.map = new Map(); this.solids = new Map(); this.walls = walls; this.key = null; }
  /** part: 부위, floor: 층(보기 거르기용), mats: S(...) 또는 재질 이름(완성 뒤 내장 단계부터) */
  g(part, floor, mats) { if (typeof mats === 'string') mats = S([ST.interior, mats]); const k = part + '|' + floor + '|' + mats.join(); let e = this.map.get(k); if (!e) this.map.set(k, e = { part, floor, mats, geo: new Geo(this) }); return e.geo; }
  /** 단면 자르기 때 속을 채울 닫힌 덩어리 */
  solid(kind, part, floor, from = ST.interior) { const k = kind + '|' + part + '|' + floor + '|' + from; let e = this.solids.get(k); if (!e) this.solids.set(k, e = { kind, part, floor, from, geo: new Geo(this) }); return e.geo; }
}

/* ---------- 평면 도우미(mm) ---------- */
/** 볼록 다각형을 반평면 a*x+b*y<=c 로 자른다 */
export function clip(poly, a, b, c) { const out = [], f = p => a * p[0] + b * p[1] - c; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q); if (fp <= 1e-6) out.push(p); if ((fp < -1e-6 && fq > 1e-6) || (fp > 1e-6 && fq < -1e-6)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); return out.length > 2 ? out : null; }
/** 볼록 다각형을 (dx,dy) 방향 평행선들로 훑어 [[시작],[끝]] 목록. gap 간격 */
export function hatchLines(poly, dx, dy, gap, off = 0) {
  const nx = -dy, ny = dx, vs = poly.map(p => p[0] * nx + p[1] * ny), lo = Math.min(...vs), hi = Math.max(...vs), out = [];
  for (let c = Math.ceil((lo - off + 1) / gap) * gap + off; c < hi - 1; c += gap) { const hits = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = p[0] * nx + p[1] * ny - c, b = q[0] * nx + q[1] * ny - c; if ((a <= 0) !== (b <= 0)) { const t = a / (a - b); hits.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
    if (hits.length === 2) { hits.sort((a, b) => a[0] * dx + a[1] * dy - b[0] * dx - b[1] * dy); out.push(hits); } }
  return out;
}
export const grow = (rs, d) => rs.map(r => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d }));
