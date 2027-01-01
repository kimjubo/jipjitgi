// 평면 캔버스 SVG 문자열. 좌표는 집 mm 그대로, 화면에서 일정한 굵기는 u(mm/px)를 곱해 만든다.
import { ROOM_TYPES } from '../core/model.js';
import { unitsOf } from '../core/units.js';
import { esc } from '../core/ui.js';
import { furnish, drawItem, drawStairs, drawLift, doorSwing, viewport } from '../drawings/plan-parts.js';
import { lightGroups } from '../engine/rules.js';
const isSlide = s => /미닫이|미서기|슬라이딩|포켓|연동|중문/.test(s || '');
const N = v => Math.round(v * 10) / 10, num = v => Math.round(v).toLocaleString('ko-KR');
const R = (x, y, w, h, a = '') => `<rect x="${N(x)}" y="${N(y)}" width="${N(w)}" height="${N(h)}" ${a}/>`;
const L = (x1, y1, x2, y2, a = '') => `<line x1="${N(x1)}" y1="${N(y1)}" x2="${N(x2)}" y2="${N(y2)}" ${a}/>`;
const T = (x, y, size, str, cls = '', a = '') => `<text x="${N(x)}" y="${N(y)}" font-size="${N(size)}" class="${cls}" ${a}>${esc(str)}</text>`;
const PAPER = viewport(0, 0, 0.02); // 도면 모듈의 1:50 종이 단위. scale(50)으로 되돌려 쓴다
const wallBox = w => { const t = w.thick / 2; return w.dir === 'h' ? [w.a - t, w.at - t, w.len + 2 * t, w.thick] : [w.at - t, w.a - t, w.thick, w.len + 2 * t]; };

/** 문·창 기호. 벽 방향을 u, 직각을 v 로 두고 그린 뒤 돌린다 */
function opening(o, w, f, u) {
  const h = w.dir === 'h', W = o.w, t = w.thick / 2, thin = 1.2 * u, ink = `stroke="var(--ink)" stroke-width="${N(thin)}"`; let s = R(-W / 2, -t - u, W, w.thick + 2 * u, 'fill="var(--bg)"');
  if (o.kind === 'open') s += L(-W / 2, -t, W / 2, -t, `${ink} stroke-dasharray="${N(5 * u)}"`) + L(-W / 2, t, W / 2, t, `${ink} stroke-dasharray="${N(5 * u)}"`);
  else if (o.kind === 'window') {
    s += R(-W / 2, -t, W, w.thick, `fill="var(--bluebg)" ${ink}`);
    if (isSlide(o.style)) s += L(-W / 2, -t * .3, W * .04, -t * .3, `stroke="var(--blue)" stroke-width="${N(2 * u)}"`) + L(-W * .04, t * .3, W / 2, t * .3, `stroke="var(--blue)" stroke-width="${N(2 * u)}"`);
    else s += L(-W / 2, 0, W / 2, 0, `stroke="var(--blue)" stroke-width="${N(2 * u)}"`);
  } else {
    let { v, h: k } = doorSwing(o, w, f); if (!h) v = -v; s += L(-W / 2, -t, -W / 2, t, ink) + L(W / 2, -t, W / 2, t, ink);
    if (/중문|연동/.test(o.style)) s += [0, 1, 2].map(i => R(-W / 2 + i * W / 3, -t * .5 + i * t * .35, W / 3, t * .25, `fill="var(--ink)"`)).join('');
    else if (isSlide(o.style)) s += R(k * W * .55 - W / 2, v * (t + 30) - 20, W, 40, `fill="var(--bg)" ${ink}`) + L(-W / 2, v * t, W / 2, v * t, `${ink} stroke-dasharray="${N(4 * u)}"`);
    else { const leaf = (hx, len, d) => L(hx, v * t, hx, v * (t + len), `stroke="var(--ink)" stroke-width="${N(2.4 * u)}"`) + `<path d="M${N(hx)} ${N(v * (t + len))}A${N(len)} ${N(len)} 0 0 ${v * d > 0 ? 1 : 0} ${N(hx - d * len)} ${N(v * t)}" fill="none" ${ink}/>`;
      s += /양/.test(o.style) ? leaf(W / 2, W / 2, 1) + leaf(-W / 2, W / 2, -1) : leaf(k * W / 2, W, k); }
  }
  return `<g transform="${h ? `translate(${N(o.x)} ${N(w.at)})` : `translate(${N(w.at)} ${N(o.y)}) rotate(90)`}">${s}</g>`;
}
/** 사슬 치수: 좌표들 사이 길이 */
function chain(vals, at, horiz, u, tick = 5) {
  let s = ''; const st = `stroke="var(--mute)" stroke-width="${N(u)}"`; if (vals.length < 2) return s;
  s += horiz ? L(vals[0], at, vals.at(-1), at, st) : L(at, vals[0], at, vals.at(-1), st);
  vals.forEach(v => { s += horiz ? L(v - tick * u, at + tick * u, v + tick * u, at - tick * u, st) : L(at - tick * u, v + tick * u, at + tick * u, v - tick * u, st); });
  for (let i = 0; i < vals.length - 1; i++) { const len = vals[i + 1] - vals[i], c = (vals[i] + vals[i + 1]) / 2, str = num(len); if (len / u < str.length * 6.5 + 4) continue;
    s += horiz ? T(c, at - 5 * u, 12 * u, str, 'dim') : T(0, 0, 12 * u, str, 'dim', `transform="translate(${N(at - 5 * u)} ${N(c)}) rotate(-90)"`); }
  return s;
}
const uniq = a => [...new Set(a)].sort((p, q) => p - q);
let fCache = { key: '', svg: '' };
/** view={x,y,w,h,u}, S=편집 상태 → 캔버스 안 전체 마크업 */
export function drawPlan(project, d, S, view, { dragging } = {}) {
  const f = d.floors[S.floor], u = view.u, bad = new Set(d.warnings.filter(w => w.floor === f.id).flatMap(w => w.ids)); let s = '';
  // 격자
  const g = u > 28 ? 5000 : 1000, minor = u < 9; let grid = '';
  if (minor) for (const [k, n] of [['x', view.w], ['y', view.h]]) for (let v = Math.ceil(view[k] / 100) * 100; v < view[k] + n; v += 100) if (v % 1000) grid += k === 'x' ? `M${v} ${N(view.y)}v${N(view.h)}` : `M${N(view.x)} ${v}h${N(view.w)}`;
  if (grid) s += `<path d="${grid}" stroke="var(--panel)" stroke-width="${N(u)}" fill="none"/>`; grid = '';
  for (let v = Math.ceil(view.x / g) * g; v < view.x + view.w; v += g) grid += `M${v} ${N(view.y)}v${N(view.h)}`; for (let v = Math.ceil(view.y / g) * g; v < view.y + view.h; v += g) grid += `M${N(view.x)} ${v}h${N(view.w)}`;
  s += `<path d="${grid}" stroke="var(--panel2)" stroke-width="${N(u)}" fill="none"/>`;
  // 아래층 비침
  const lo = S.opts.below && d.floors[S.floor - 1];
  if (lo) { s += `<g class="ghost">` + lo.rects.map(r => R(r.x, r.y, r.w, r.h, 'fill="var(--panel)"')).join('') + lo.walls.map(w => R(...wallBox(w), 'fill="var(--line)"')).join('');
    s += lo.rooms.filter(r => r.type === 'stairs' || r.type === 'lift').map(r => R(r.x, r.y, r.w, r.h, `fill="var(--pinkbg)" stroke="var(--pink)" stroke-width="${N(2 * u)}" stroke-dasharray="${N(6 * u)}"`)).join('') + '</g>'; }
  // 방 바닥
  const mine = !!S.unit && new Set(unitsOf(d).find(u => u.id === S.unit)?.rooms.map(r => r.id));
  for (const r of f.rooms) { const sel = S.sel?.kind === 'room' && S.sel.id === r.id;
    s += R(r.x, r.y, r.w, r.h, r.type === 'void' ? 'fill="var(--bg)" fill-opacity=".6"' : `fill="${ROOM_TYPES[r.type]?.color || '#e8e8e4'}" fill-opacity="${lo ? .82 : 1}"`);
    if (r.type === 'void') s += L(r.x, r.y, r.x + r.w, r.y + r.h, `stroke="var(--mute)" stroke-width="${N(u)}"`) + L(r.x + r.w, r.y, r.x, r.y + r.h, `stroke="var(--mute)" stroke-width="${N(u)}"`);
    if (mine && mine.has(r.id) && !sel) s += R(r.x, r.y, r.w, r.h, 'fill="var(--accent)" fill-opacity=".22"');
    if (sel) s += R(r.x, r.y, r.w, r.h, 'fill="var(--blue)" fill-opacity=".12"'); }
  // 가구·계단: 방이 그대로면 다시 계산하지 않는다
  const key = JSON.stringify([f.id, S.opts.furniture, f.height, project.house.system, project.house.finishes.heating, S.floor, f.rooms, f.walls.map(w => w.openings.map(o => [o.id, o.w, o.x, o.y, o.flip, o.style]))]);
  if (key !== fCache.key) { let q = '';
    for (const r of f.rooms) try { if (r.type === 'stairs') { const dn = f.index > 0; q += drawStairs(r, f, PAPER, { down: dn, height: (dn ? d.floors[f.index - 1] : f).height }).svg; } else if (r.type === 'lift') q += drawLift(r, f, PAPER); else if (S.opts.furniture) q += furnish(r, f, project).items.map(i => drawItem(i, PAPER)).join(''); } catch (e) { if (!dragging) console.warn('가구 배치', r.name, e.message); }
    fCache = { key, svg: q }; }
  s += `<g transform="scale(50)" class="furn" opacity=".72">${fCache.svg}</g>`;
  // 벽
  s += f.walls.filter(w => !w.ext).map(w => R(...wallBox(w), 'fill="var(--mute)"')).join('') + f.walls.filter(w => w.ext).map(w => R(...wallBox(w), 'fill="var(--ink)"')).join('');
  if (S.mode === 'wall') s += f.walls.map(w => w.dir === 'h' ? L(w.a, w.at, w.b, w.at, 'class="wl"') : L(w.at, w.a, w.at, w.b, 'class="wl"')).join('').replaceAll('class="wl"', `stroke="var(--pink)" stroke-width="${N(3 * u)}"`);
  // 개구부
  for (const w of f.walls) for (const o of w.openings) { s += opening(o, w, f, u); if (bad.has(o.id)) s += `<circle cx="${o.x}" cy="${o.y}" r="${N(16 * u)}" fill="none" stroke="var(--bad)" stroke-width="${N(3 * u)}"/>`; }
  for (const o of f.orphans) s += R(o.x - (o.dir === 'h' ? o.w / 2 : 80), o.y - (o.dir === 'h' ? 80 : o.w / 2), o.dir === 'h' ? o.w : 160, o.dir === 'h' ? 160 : o.w, `fill="var(--badbg)" stroke="var(--bad)" stroke-width="${N(2 * u)}" stroke-dasharray="${N(5 * u)}"`);
  // 겹침
  for (let i = 0; i < f.rooms.length; i++) for (let j = i + 1; j < f.rooms.length; j++) { const a = f.rooms[i], b = f.rooms[j], x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y; if (w > 1 && h > 1) s += R(x, y, w, h, `fill="var(--bad)" fill-opacity=".28" stroke="var(--bad)" stroke-width="${N(2 * u)}"`); }
  // 이름표
  const dark = new Set(lightGroups(f).filter(g => g.glass < g.area * .1 || g.vent < g.area * .05).flatMap(g => g.ids));
  for (const r of f.rooms) { const pw = (r.w - 200) / u, ph = (r.h - 200) / u, cx = r.x + r.w / 2, cy = r.y + r.h / 2; if (pw < 26 || ph < 16) continue;
    const fs = Math.min(15, Math.max(9, pw / Math.max(3, r.name.length * 1.02))), lines = [[r.name, fs, 'nm']];
    if (ph > fs * 2.6 && pw > 44) lines.push([(Math.round(r.area * 10) / 10).toLocaleString('ko-KR') + '㎡', Math.min(12.5, fs), 'ar']);
    if (dark.has(r.id) && ph > fs * 3.8 && pw > 50) lines.push(['채광 부족', Math.min(12.5, fs), 'bad']);
    const H = lines.reduce((v, l) => v + l[1] * 1.25, 0); let y = cy - H * u / 2; for (const [str, z, c] of lines) { y += z * 1.25 * u; s += T(cx, y - z * .3 * u, z * u, str, c, `stroke-width="${N(3.5 * u)}"`); }
    if (dark.has(r.id) && lines.length < 3) s += `<circle cx="${N(r.x + r.w - 14 * u)}" cy="${N(r.y + 14 * u)}" r="${N(5 * u)}" fill="var(--bad)"/>`; }
  // 전체 치수
  if (S.opts.dims && f.rooms.length) { const b = f.bbox, t = f.walls.find(w => w.ext)?.thick / 2 || 0, xs = uniq(f.rooms.flatMap(r => [r.x, r.x + r.w])), ys = uniq(f.rooms.flatMap(r => [r.y, r.y + r.h]));
    s += chain(xs, b.y - t - 16 * u, true, u) + chain([b.x, b.x + b.w], b.y - t - 36 * u, true, u) + chain(ys, b.x - t - 16 * u, false, u) + chain([b.y, b.y + b.h], b.x - t - 36 * u, false, u); }
  return s;
}
/** 선택·자석·미리보기 덧그림 */
export function drawOverlay(d, S, view, coarse) {
  const u = view.u;
  const f = d.floors[S.floor], blue = 'var(--blue)'; let s = '';
  for (const g of S.guides || []) s += g.dir === 'v' ? L(g.at, -1e5, g.at, 1e5, `stroke="var(--pink)" stroke-width="${N(2 * u)}"`) : L(-1e5, g.at, 1e5, g.at, `stroke="var(--pink)" stroke-width="${N(2 * u)}"`);
  const tag = (x, y, str) => { const w = str.length * 7.6 + 14; x = Math.max(view.x + (w / 2 + 4) * u, Math.min(view.x + view.w - (w / 2 + 4) * u, x)); return R(x - w / 2 * u, y - 11 * u, w * u, 22 * u, `rx="${N(4 * u)}" fill="${blue}"`) + T(x, y + 4.6 * u, 13 * u, str, 'tag'); };
  const knob = (x, y, w = 0, h = 0) => { const k = (coarse ? 13 : 10) * u; return R(x - (w || k) / 2, y - (h || k) / 2, w || k, h || k, `rx="${N(2.5 * u)}" fill="var(--bg)" stroke="${blue}" stroke-width="${N(2 * u)}"`); };
  if (S.sel?.kind === 'room') { const r = f.rooms.find(q => q.id === S.sel.id); if (r) {
    s += R(r.x, r.y, r.w, r.h, `fill="none" stroke="${blue}" stroke-width="${N(2.5 * u)}"`);
    if (S.mode !== 'wall') for (const [i, j] of [[0, 0], [.5, 0], [1, 0], [1, .5], [1, 1], [.5, 1], [0, 1], [0, .5]]) { const long = 22 * u; s += knob(r.x + i * r.w, r.y + j * r.h, i === .5 && r.w / u > 70 ? long : 0, j === .5 && r.h / u > 70 ? long : 0); }
    if (r.w / u > 60) s += tag(r.x + r.w / 2, r.y + r.h + 24 * u, num(r.w)); if (r.h / u > 30) s += tag(r.x + r.w + 38 * u, r.y + r.h / 2, num(r.h)); } }
  if (S.sel?.kind === 'open') for (const w of f.walls) { const o = w.openings.find(q => q.id === S.sel.id); if (!o) continue; const h = w.dir === 'h', c = h ? o.x : o.y, a = c - o.w / 2, b = c + o.w / 2, e = w.thick / 2 + 14 * u, P = (p, v) => h ? [p, w.at + v] : [w.at + v, p];
    s += h ? R(a, w.at - w.thick / 2 - 4 * u, o.w, w.thick + 8 * u, `fill="none" stroke="${blue}" stroke-width="${N(2.5 * u)}"`) : R(w.at - w.thick / 2 - 4 * u, a, w.thick + 8 * u, o.w, `fill="none" stroke="${blue}" stroke-width="${N(2.5 * u)}"`);
    s += knob(...P(a, 0)) + knob(...P(b, 0)); const lab = (p, q) => { if ((q - p) / u < 34) return ''; const [x, y] = P((p + q) / 2, h ? e + 4 * u : e + 14 * u); return L(...P(p, h ? e + 4 * u : e + 14 * u), ...P(q, h ? e + 4 * u : e + 14 * u), `stroke="${blue}" stroke-width="${N(u)}"`) + tag(x, y, num(q - p)); };
    s += lab(w.a, a) + lab(a, b) + lab(b, w.b); }
  if (S.sel?.kind === 'wall') { const k = S.sel, h = k.dir === 'h', P = (p, v) => h ? [p, v] : [v, p]; s += L(...P(k.a, k.at), ...P(k.b, k.at), `stroke="${blue}" stroke-width="${N(6 * u)}" stroke-linecap="round"`);
    for (const e of k.near || []) { const c = e.lo + (e.hi - e.lo) * .74, m = (k.at + e.at) / 2; if (Math.abs(k.at - e.at) / u > 44) s += L(...P(c, k.at), ...P(c, e.at), `stroke="${blue}" stroke-width="${N(u)}"`) + tag(...P(c, m), num(Math.abs(k.at - e.at))); } }
  if (S.trace?.pts.length) { const q = S.trace.pts, pink = 'var(--bad)'; if (q[1]) s += L(...q[0], ...q[1], `stroke="${pink}" stroke-width="${N(2.5 * u)}"`); // 밑그림 크기 맞추는 두 점
    for (const [x, y] of q) s += `<circle cx="${N(x)}" cy="${N(y)}" r="${N(9 * u)}" fill="none" stroke="${pink}" stroke-width="${N(2.5 * u)}"/>` + L(x - 4 * u, y, x + 4 * u, y, `stroke="${pink}" stroke-width="${N(1.5 * u)}"`) + L(x, y - 4 * u, x, y + 4 * u, `stroke="${pink}" stroke-width="${N(1.5 * u)}"`); }
  if (S.ghost) { const q = S.ghost; if (q.kind === 'room') s += R(q.x, q.y, q.w, q.h, `fill="${q.bad ? 'var(--badbg)' : 'var(--bluebg)'}" fill-opacity=".75" stroke="${q.bad ? 'var(--bad)' : blue}" stroke-width="${N(2 * u)}" stroke-dasharray="${N(6 * u)}"`) + tag(q.x + q.w / 2, q.y + q.h / 2, q.label);
    else { const h = q.w.dir === 'h'; s += h ? R(q.c - q.width / 2, q.w.at - q.w.thick / 2, q.width, q.w.thick, `fill="${blue}"`) : R(q.w.at - q.w.thick / 2, q.c - q.width / 2, q.w.thick, q.width, `fill="${blue}"`); } }
  return s;
}
