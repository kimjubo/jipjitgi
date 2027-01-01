// 창과 문. 창은 고정 메시, 문짝은 움직이는 부품(movers)으로 돌려준다.
import { doorSwing } from '../drawings/plan-parts.js';
import { ROOM_TYPES } from '../core/model.js';
import { Geo, S, ST } from './geo.js';
import { at, rbox } from './shell.js';
import { onLift, liftDoorAt } from './lift.js';
import { manyUnits } from '../drawings/units.js';
import { glassDoorAt } from './shops.js';
const N = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }, K = 1 / 1000;
const basis = w => { const h = w.dir === 'h', n = w.ext ? N[w.face] : h ? [0, 1] : [1, 0]; return { p: h ? [0, w.at] : [w.at, 0], dx: h ? 1 : 0, dy: h ? 0 : 1, nx: n[0], ny: n[1] }; };
const slide = s => /미닫이|미서기|슬라이딩|포켓|연동|중문/.test(s || '');

export function buildOpenings(P, d, W) {
  const movers = [], snaps = [], many = !!manyUnits(d);
  for (const f of d.floors) for (const w of f.walls) for (const o of w.openings) { P.key = P.walls.of.get(w); const r = basis(w), c = w.dir === 'h' ? o.x : o.y, z = f.z0 + (o.sill || 0); for (const s of [-1, 1]) for (const zz of [z, z + o.h]) snaps.push({ p: at(r, c + s * o.w / 2, (w.ext ? 1 : 0) * w.thick / 2, zz), floor: f.index });
    if (o.kind === 'window') windowAt(P, f, w, o, r, c, z, W); else if (o.kind === 'door' && onLift(f, w)) liftDoorAt(P, f, w, o, r, c, movers); else if (o.kind === 'door') doorAt(P, f, w, o, r, c, W, movers, many); else openAt(P, f, w, o, r, c); }
  P.key = null; return { movers, snaps };
}
/** 네모 틀 */
const ring = (g, r, s0, s1, z0, z1, d0, d1, k, kb = k) => { rbox(g, r, s0, s0 + k, d0, d1, z0, z1); rbox(g, r, s1 - k, s1, d0, d1, z0, z1); rbox(g, r, s0 + k, s1 - k, d0, d1, z1 - k, z1); rbox(g, r, s0 + k, s1 - k, d0, d1, z0, z0 + kb); };
const pane = (g, r, s0, s1, z0, z1, d) => g.face([[s0, d, z0], [s1, d, z0], [s1, d, z1], [s0, d, z1]].map(p => at(r, ...p)), [r.nx, 0, r.ny]);
function liner(P, f, w, o, r, c, z, dIn, sillBoard) { // 안쪽 창틀 둘레 판
  const g = P.g('trim', f.index, 'inner'), s0 = c - o.w / 2, s1 = c + o.w / 2, e = -w.thick / 2, z1 = z + o.h, b = 14, k = 45; rbox(g, r, s0, s0 + b, e, dIn, z, z1); rbox(g, r, s1 - b, s1, e, dIn, z, z1); rbox(g, r, s0, s1, e, dIn, z1 - b, z1);
  rbox(g, r, s0 - k, s0 + 2, e - 12, e, z - (sillBoard ? k : 0), z1 + k); rbox(g, r, s1 - 2, s1 + k, e - 12, e, z - (sillBoard ? k : 0), z1 + k); rbox(g, r, s0, s1, e - 12, e, z1 - 2, z1 + k);
  if (sillBoard) rbox(P.g('trim', f.index, 'wood'), r, s0 - k, s1 + k, e - 45, dIn, z - 6, z + 18);
}
function windowAt(P, f, w, o, r, c, z, W) {
  const m = S([ST.window, 'frame']), g = P.g('opening', f.index, m), gl = P.g('opening', f.index, S([ST.window, /욕실/.test('') ? 'frost' : 'glass'])), s0 = c - o.w / 2, s1 = c + o.w / 2, z1 = z + o.h, out = w.ext ? w.thick / 2 : 55, dc = w.ext ? out - Math.min(100, W.ts * .6 + 20) : 0, D = 55;
  ring(g, r, s0, s1, z, z1, dc - D, dc + D, 45); if (w.ext) { rbox(g, r, s0 - 30, s1 + 30, dc, out + 35, z - 22, z); const j = P.g('trim', f.index, S([ST.clad, 'trim'])); rbox(j, r, s0, s0 + 6, dc + D, out + 4, z, z1); rbox(j, r, s1 - 6, s1, dc + D, out + 4, z, z1); rbox(j, r, s0, s1, dc + D, out + 4, z1 - 6, z1); }
  const a = s0 + 45, b = s1 - 45, lo = z + 45, hi = z1 - 45;
  if (slide(o.style)) { const n = o.w >= 3600 ? 4 : 2, q = (b - a) / n; for (let i = 0; i < n; i++) { const v = ((i % 2 ? 1 : -1) * (n === 4 && i > 1 ? -1 : 1)) * 24 + dc, u0 = a + i * q - (i ? 28 : 0), u1 = a + (i + 1) * q + (i < n - 1 ? 28 : 0); ring(g, r, u0, u1, lo, hi, v - 19, v + 19, 52); pane(gl, r, u0 + 52, u1 - 52, lo + 52, hi - 52, v); } }
  else { const fix = /고정|픽스|FIX/i.test(o.style), n = o.w > 2000 ? 2 : 1, q = (b - a) / n; for (let i = 0; i < n; i++) { const u0 = a + i * q, u1 = u0 + q, k = fix ? 14 : 48; ring(g, r, u0, u1, lo, hi, dc - 24, dc + 30, k); pane(gl, r, u0 + k, u1 - k, lo + k, hi - k, dc); if (!fix) rbox(P.g('opening', f.index, S([ST.window, 'handle'])), r, (u0 + u1) / 2 - 60, (u0 + u1) / 2 + 60, dc - 48, dc - 24, lo + 12, lo + 34); } }
  if (w.ext) liner(P, f, w, o, r, c, z, dc - D, (o.sill || 0) > 250);
}
function doorAt(P, f, w, o, r, c, W, movers, many) {
  const ext = w.ext, from = ext ? ST.window : ST.interior, T = w.thick, z0 = f.z0, z1 = z0 + o.h, s0 = c - o.w / 2, s1 = c + o.w / 2, fr = P.g('opening', f.index, S([from, ext ? 'frame' : 'inner'])), sl = slide(o.style), sw = doorSwing(o, w, f), along = [r.dx, r.dy], v = w.dir === 'h' ? [0, sw.v] : [sw.v, 0], nSign = v[0] * r.nx + v[1] * r.ny, mid = /중문|연동/.test(o.style);
  if (o.style === '유리문') return glassDoorAt(P, f, w, o, r, c, W, movers, sw, v, nSign); const fire = many && !ext && o.style === '현관문'; // 공용 복도 쪽 집 현관문은 민짜 방화문
  const dc = ext ? T / 2 - 90 : 0, dh = ext ? 60 : T / 2 + 8, J = 38; rbox(fr, r, s0, s0 + J, dc - dh, dc + dh, z0, z1); rbox(fr, r, s1 - J, s1, dc - dh, dc + dh, z0, z1); rbox(fr, r, s0, s1, dc - dh, dc + dh, z1 - J, z1);
  if (ext) { rbox(fr, r, s0, s1, dc - 60, dc + 70, z0 - 20, z0 + 18); liner(P, f, w, o, r, c, z0, dc - 60, false); }
  else for (const q of [-1, 1]) { const a = q * T / 2, b = q * (T / 2 + 13), g = fr, k = 55; rbox(g, r, s0 - k, s0 + 2, a, b, z0, z1 + k); rbox(g, r, s1 - 2, s1 + k, a, b, z0, z1 + k); rbox(g, r, s0, s1, a, b, z1 - 2, z1 + k); }
  const push = (parts, a0, a1) => movers.push({ wall: P.key, parts, a0, a1, floor: f.index, from, part: 'door', c: at(r, c, 0, z0), w: o.w * K, ext });
  const H = (o.h - J - 8) * K, y0 = (z0 + 6) * K, ang = (x, y) => Math.atan2(-y, x);
  if (sl && mid) { const q = (o.w - 2 * J) / 3; for (let i = 0; i < 3; i++) { const g = new Geo(), gl = new Geo(), L = q * K + .02, e = .028; g.box(0, 0, -.014, e, H, .014); g.box(L - e, 0, -.014, L, H, .014); g.box(e, 0, -.014, L - e, .09, .014); g.box(e, H - e, -.014, L - e, H, .014); g.box(e, H * .42, -.012, L - e, H * .42 + .02, .012); gl.face([[e, .09, 0], [L - e, .09, 0], [L - e, H - e, 0], [e, H - e, 0]], [0, 0, 1]);
      const pos = s => { const p = at(r, s, (i - 1) * 34, 0); return [p[0], y0, p[2]]; }, a = ang(...along); push([['dark', g], ['glass', gl]], { rot: a, pos: pos(s0 + J + i * q) }, { rot: a, pos: pos(s0 + J + (sw.h < 0 ? 2 : 0) * q + (i - 1) * 12) }); } return; }
  if (sl) { const g = new Geo(), k = new Geo(), L = o.w * K; g.box(0, 0, -.018, L, H + .03, .018); k.box(L / 2 - .02 + (sw.h * L) * .38, .9, -.03, L / 2 + .02 + (sw.h * L) * .38, 1.15, .03); const y = nSign * (T / 2 + 40), a = ang(...along), pos = s => { const p = at(r, s, y, 0); return [p[0], y0, p[2]]; }; push([['door', g], ['handle', k]], { rot: a, pos: pos(s0) }, { rot: a, pos: pos(s0 - sw.h * o.w * .94) }); rbox(fr, r, Math.min(s0, s0 - sw.h * o.w), Math.max(s1, s1 - sw.h * o.w), nSign * T / 2, nSign * (T / 2 + 70), z1 + 4, z1 + 44); return; }
  const two = /양개|양여닫이/.test(o.style), leaf = (h, L) => { const g = new Geo(), k = new Geo(), e = .02; g.box(0, 0, -e, L, H, e); if (fire) ; else if (!ext) { for (const s of [-1, 1]) for (const [a, b] of [[.12, .42], [.47, .95]]) g.box(.12, H * a, s * e, L - .12, H * b - .02, s * (e + .006)); } else { k.box(.1, .3, e, .13, H - .3, e + .006); k.box(L * .52, H * .55, -e - .005, L * .62, H * .92, e + .005); }
    if (ext) k.box(L - .13, .55, e, L - .1, 1.65, e + .05); for (const s of [-1, 1]) k.box(L - .17, .98, s * e, L - .05, 1.0, s * (e + .045)); k.box(L - .075, .96, -e - .02, L - .05, 1.03, e + .02);
    const dir = along.map(q => q * -h), a = ang(...dir), b = ang(...v); let dlt = b - a; dlt = Math.atan2(Math.sin(dlt), Math.cos(dlt)); const p = at(r, c + h * (o.w / 2 - J), ext ? dc + nSign * 20 : nSign * (T / 2 - 20), 0), pos = [p[0], y0, p[2]]; push([[fire ? 'firedoor' : ext ? 'entrydoor' : 'door', g], ['handle', k]], { rot: a, pos }, { rot: a + dlt * .96, pos }); };
  if (two) { leaf(-1, (o.w / 2 - J) * K); leaf(1, (o.w / 2 - J) * K); } else leaf(sw.h, (o.w - 2 * J) * K);
}
/** 뚫린 곳이 보이드에 닿으면 난간 */
function openAt(P, f, w, o, r, c) {
  const t = id => f.rooms.find(q => q.id === id)?.type, k = [0, 1].find(i => ROOM_TYPES[t(w.rooms[i])]?.noArea); if (k == null) return; const s0 = c - o.w / 2, s1 = c + o.w / 2; railing(P.g('rail', f.index, 'dark'), r, s0, s1, 0, f.z0, 1200);
}
export function railing(g, r, s0, s1, d, z, h) { rbox(g, r, s0, s1, d - 20, d + 20, z + h - 35, z + h); rbox(g, r, s0, s1, d - 10, d + 10, z + 80, z + 100); const n = Math.max(1, Math.ceil((s1 - s0) / 110)); for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; rbox(g, r, s - 6, s + 6, d - 6, d + 6, z, z + h - 30); } }
