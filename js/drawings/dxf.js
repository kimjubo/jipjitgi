// 평면 DXF(R12 ASCII). 집 모델에서 바로 벡터를 뽑는다. DOM 없음(node에서 시험 가능).
// 좌표: 1단위 = 1mm, 1:1 실제 크기. CAD는 y가 위로 가므로 뒤집는다. 원점 = 전체 층 평면의 남서쪽 끝(벽 중심선).
// 한글은 \U+XXXX 로 적어 파일 전체를 ASCII로 유지한다.
// 근거: https://ezdxf.readthedocs.io/en/stable/dxfinternals/fileencoding.html (확인 2026-12-30)
import { outlineLoops, bboxOf, ROOM_TYPES } from '../core/model.js';
import { doorSwing } from './plan-parts.js'; // 문 여는 방향은 평면도와 같은 규칙

export const LAYERS = {
  WALL: { color: 7, ltype: 'CONTINUOUS', label: '벽' },
  OPENING: { color: 4, ltype: 'CONTINUOUS', label: '창·문' },
  TEXT: { color: 3, ltype: 'CONTINUOUS', label: '실명·면적' },
  DIM: { color: 1, ltype: 'CONTINUOUS', label: '치수' },
  CENTER: { color: 8, ltype: 'CENTER', label: '벽 중심선' }
};
const TXT = 125;          // 1:50으로 뽑으면 2.5mm 글자
const NUM_W = 0.62;       // 숫자 글자폭/높이 어림값
const SLIDING = /미닫이|미서기|슬라이딩|포켓|연동|중문/, DOUBLE = /양개|양여닫이/;
const isSlidingDoor = o => SLIDING.test(o.style || '');

/* ---------- 모델 → 도형 ---------- */
/** 벽 사각형. 만나는 직각 벽 두께의 절반만큼 늘려 모서리를 채운다 */
export function wallRects(floor) {
  return floor.walls.map(w => {
    const reach = p => Math.max(0, ...floor.walls.filter(c => c.dir !== w.dir && c.at === p && c.a <= w.at && c.b >= w.at).map(c => c.thick / 2));
    const a = w.a - reach(w.a), b = w.b + reach(w.b), t = w.thick;
    return w.dir === 'h' ? { x: a, y: w.at - t / 2, w: b - a, h: t } : { x: w.at - t / 2, y: a, w: t, h: b - a };
  });
}
const span = (w, o) => [Math.max(w.a, w.a + o.off), Math.min(w.b, w.a + o.off + o.w)];
/** 벽 덩어리에서 개구부를 뺀 닫힌 외곽선들 */
export function wallLoops(floor) {
  const holes = floor.walls.flatMap(w => w.openings.map(o => {
    const [s, e] = span(w, o), t = w.thick;
    return w.dir === 'h' ? { x: s, y: w.at - t / 2, w: e - s, h: t } : { x: w.at - t / 2, y: s, w: t, h: e - s };
  })).filter(r => r.w > 0 && r.h > 0);
  return outlineLoops(wallRects(floor), holes);
}
/** 여닫이 문짝들 [{hinge, tip, latch, r}]. 양개문은 두 짝 */
export function leavesOf(w, o, floor) {
  const [s, e] = span(w, o), { v, h } = doorSwing(o, w, floor), n = v * w.thick / 2, P = (along, across) => w.dir === 'h' ? [along, w.at + across] : [w.at + across, along];
  const leaf = (hinge, r, d) => ({ hinge: P(hinge, n), tip: P(hinge, n + v * r), latch: P(hinge + d * r, n), r });
  return DOUBLE.test(o.style || '') ? [leaf(s, (e - s) / 2, 1), leaf(e, (e - s) / 2, -1)] : [h < 0 ? leaf(s, e - s, 1) : leaf(e, e - s, -1)];
}

/** 한 층 → 도형 목록. ox = 가로로 옮길 거리, base = {x0, y1} 공통 원점 */
export function floorPrims(floor, { base, ox = 0, title = '' } = {}) {
  const out = [], X = x => x - base.x0 + ox, Y = y => base.y1 - y, pt = ([x, y]) => [X(x), Y(y)];
  const line = (layer, a, b, lt) => out.push({ t: 'line', layer, a: pt(a), b: pt(b), lt });
  const text = (layer, p, s, h, rot = 0) => out.push({ t: 'text', layer, p: pt(p), s: String(s), h, rot });
  for (const loop of wallLoops(floor)) out.push({ t: 'poly', layer: 'WALL', pts: loop.map(pt) });

  for (const w of floor.walls) {
    const P = (along, across) => w.dir === 'h' ? [along, w.at + across] : [w.at + across, along], T = w.thick / 2;
    line('CENTER', P(w.a, 0), P(w.b, 0));
    for (const o of w.openings) {
      const [s, e] = span(w, o), m = (s + e) / 2; if (e - s <= 0) continue;
      if (o.kind === 'open') { for (const k of [-T, T]) line('OPENING', P(s, k), P(e, k), 'DASHED'); continue; }
      if (o.kind === 'window') {
        for (const k of [-T, T]) line('OPENING', P(s, k), P(e, k));
        if (/미서기|미닫이|슬라이딩/.test(o.style || '')) { // 두 짝이 어긋나 겹침
          for (const [a, b, k] of [[s, m + 30, -20], [m - 30, e, 20]]) out.push({ t: 'poly', layer: 'OPENING', pts: [P(a, k - 15), P(b, k - 15), P(b, k + 15), P(a, k + 15)].map(pt) });
        } else for (const k of [-15, 15]) line('OPENING', P(s, k), P(e, k));
        continue;
      }
      if (isSlidingDoor(o)) {
        for (const k of [-T, T]) line('OPENING', P(s, k), P(e, k), 'DASHED');
        const sw = doorSwing(o, w, floor), y = sw.v * (T + 25), dx = (e - s) * .62 * -sw.h; // 미닫이: 벽 옆으로 비켜난 문짝
        for (const [a, b, k] of /중문|연동/.test(o.style) ? [[s, m + 30, -20], [m - 30, e, 20]] : [[s + dx, e + dx, y]]) out.push({ t: 'poly', layer: 'OPENING', pts: [P(a, k - 15), P(b, k - 15), P(b, k + 15), P(a, k + 15)].map(pt) });
        continue;
      }
      for (const lf of leavesOf(w, o, floor)) {
        const c = pt(lf.hinge), a1 = angle(c, pt(lf.latch)), a2 = angle(c, pt(lf.tip)), ccw = (a2 - a1 + 360) % 360 < 180;
        line('OPENING', lf.hinge, lf.tip); out.push({ t: 'arc', layer: 'OPENING', c, r: lf.r, a1: ccw ? a1 : a2, a2: ccw ? a2 : a1 });
      }
    }
  }
  for (const r of floor.rooms) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, h = Math.min(TXT * 1.4, r.w / Math.max(4, [...r.name].length + 1)), noArea = ROOM_TYPES[r.type]?.noArea;
    text('TEXT', [cx, cy - h * .8], r.name, h);
    text('TEXT', [cx, cy + h * .9], noArea ? 'OPEN' : r.area.toFixed(1) + ' m2', h * .75);
    if (noArea) { line('CENTER', [r.x, r.y], [r.x + r.w, r.y + r.h], 'DASHED'); line('CENTER', [r.x + r.w, r.y], [r.x, r.y + r.h], 'DASHED'); }
  }
  dims(floor, line, text);
  const b = floor.bbox;
  if (title) { text('TEXT', [b.x + b.w / 2, b.y + b.h + 3300], title, TXT * 2); text('TEXT', [b.x + b.w / 2, b.y + b.h + 3750], '단위 mm, 1:1 실제 크기. 치수는 벽 중심선 기준. 건축사 확인 전 검토용', TXT); }
  return out;
}
const angle = (c, p) => { const a = Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI; return Math.round((a + 360) % 360 * 1e4) / 1e4; };

/** 네 면 치수: 안쪽부터 창·문 → 꺾임·칸 → 전체. 점선·눈금·글자를 낱개 선으로 풀어 어느 CAD에서나 열린다 */
function dims(f, line, text) {
  const b = f.bbox, uniq = a => [...new Set(a.map(v => Math.round(v * 10) / 10))].sort((p, q) => p - q);
  for (const face of ['N', 'S', 'W', 'E']) {
    const horiz = face === 'N' || face === 'S', lo = horiz ? b.x : b.y, hi = lo + (horiz ? b.w : b.h), out = face === 'N' || face === 'W' ? -1 : 1;
    const edge = face === 'N' ? b.y : face === 'S' ? b.y + b.h : face === 'W' ? b.x : b.x + b.w, ws = f.walls.filter(w => w.face === face);
    const rooms = f.rooms.filter(r => ws.some(w => w.rooms.includes(r.id)));
    const chains = [uniq([lo, hi, ...ws.flatMap(w => w.openings.flatMap(o => span(w, o)))]), uniq([lo, hi, ...rooms.flatMap(r => horiz ? [r.x, r.x + r.w] : [r.y, r.y + r.h])]), [lo, hi]];
    const rows = chains.filter((c, i) => i === 2 || c.length > 2);
    rows.forEach((c, i) => {
      const at = edge + out * (1300 + i * 450), P = (along, across) => horiz ? [along, across] : [across, along];
      line('DIM', P(lo, at), P(hi, at));
      c.forEach(v => { line('DIM', P(v, at - out * 200), P(v, at + out * 100)); line('DIM', horiz ? [v - 50, at + 50] : [at - 50, v + 50], horiz ? [v + 50, at - 50] : [at + 50, v - 50]); });
      for (let k = 0; k < c.length - 1; k++) {
        const len = c[k + 1] - c[k], s = String(Math.round(len)), tight = len < s.length * TXT * NUM_W; // 좁은 칸은 선 반대쪽에
        text('DIM', P((c[k] + c[k + 1]) / 2, at + (tight ? 1 : -1) * TXT * .85), s, TXT, horiz ? 0 : 90);
      }
    });
  }
}
/** 층 하나 또는 전체. floorId 없으면 모든 층을 옆으로 나란히 */
export function planPrims(project, d, floorId) {
  const all = d.floors.filter(f => f.rooms.length), pick = floorId ? all.filter(f => f.id === floorId) : all;
  if (!pick.length) return { prims: [], floors: [] };
  const bb = bboxOf(all.map(f => f.bbox)), base = { x0: bb.x, y1: bb.y + bb.h }; // 층끼리 원점이 같아 겹쳐 볼 수 있다
  const prims = pick.flatMap((f, i) => floorPrims(f, { base, ox: i * (bb.w + 6000), title: f.name + ' 평면도' }));
  return { prims, floors: pick };
}

/* ---------- DXF 쓰기 ---------- */
const real = v => { const s = (Math.round(v * 1e4) / 1e4 || 0).toString(); return s.includes('.') ? s : s + '.0'; };
export const dxfText = s => [...String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\\U\+/gi, 'U+').replace(/\^/g, '^ ')].map(c => {
  if (c >= ' ' && c <= '~') return c; const n = c.codePointAt(0);
  return n < 32 || n === 127 ? '' : n > 0xffff ? '?' : '\\U+' + n.toString(16).toUpperCase().padStart(4, '0');
}).join('');
/** 도형 범위. {x0,y0,x1,y1} */
export function extents(prims, layer) {
  const xs = [], ys = [], add = ([x, y]) => { xs.push(x); ys.push(y); };
  for (const p of prims) { if (layer && p.layer !== layer) continue;
    if (p.t === 'line') { add(p.a); add(p.b); } else if (p.t === 'poly') p.pts.forEach(add); else if (p.t === 'text') add(p.p);
    else if (p.t === 'arc') [p.a1, p.a2].forEach(a => add([p.c[0] + p.r * Math.cos(a * Math.PI / 180), p.c[1] + p.r * Math.sin(a * Math.PI / 180)])); }
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
export function writeDXF(prims) {
  const L = [], g = (...a) => { for (let i = 0; i < a.length; i += 2) L.push(String(a[i]).padStart(3), a[i + 1]); };
  const e = prims.length ? extents(prims) : { x0: 0, y0: 0, x1: 1000, y1: 1000 }, w = e.x1 - e.x0, hh = e.y1 - e.y0;
  g(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_1252',
    9, '$EXTMIN', 10, real(e.x0), 20, real(e.y0), 30, '0.0', 9, '$EXTMAX', 10, real(e.x1), 20, real(e.y1), 30, '0.0',
    9, '$LUNITS', 70, 2, 9, '$LUPREC', 70, 1, 9, '$LTSCALE', 40, '1.0', 9, '$HANDLING', 70, 0, 0, 'ENDSEC');
  g(0, 'SECTION', 2, 'TABLES');
  g(0, 'TABLE', 2, 'VPORT', 70, 1, 0, 'VPORT', 2, '*ACTIVE', 70, 0, 10, '0.0', 20, '0.0', 11, '1.0', 21, '1.0', 12, real((e.x0 + e.x1) / 2), 22, real((e.y0 + e.y1) / 2),
    13, '0.0', 23, '0.0', 14, '100.0', 24, '100.0', 15, '100.0', 25, '100.0', 16, '0.0', 26, '0.0', 36, '1.0', 17, '0.0', 27, '0.0', 37, '0.0',
    40, real(Math.max(hh, w / 1.6) * 1.1), 41, '1.6', 42, '50.0', 43, '0.0', 44, '0.0', 50, '0.0', 51, '0.0', 71, 0, 72, 100, 73, 1, 74, 1, 75, 0, 76, 0, 77, 0, 78, 0, 0, 'ENDTAB');
  g(0, 'TABLE', 2, 'LTYPE', 70, 3,
    0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0',
    0, 'LTYPE', 2, 'DASHED', 70, 0, 3, 'Dashed', 72, 65, 73, 2, 40, '150.0', 49, '100.0', 49, '-50.0',
    0, 'LTYPE', 2, 'CENTER', 70, 0, 3, 'Center', 72, 65, 73, 4, 40, '600.0', 49, '400.0', 49, '-75.0', 49, '50.0', 49, '-75.0', 0, 'ENDTAB');
  g(0, 'TABLE', 2, 'LAYER', 70, Object.keys(LAYERS).length + 1, 0, 'LAYER', 2, '0', 70, 0, 62, 7, 6, 'CONTINUOUS');
  for (const [n, l] of Object.entries(LAYERS)) g(0, 'LAYER', 2, n, 70, 0, 62, l.color, 6, l.ltype);
  g(0, 'ENDTAB');
  g(0, 'TABLE', 2, 'STYLE', 70, 1, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, '0.0', 41, '1.0', 50, '0.0', 71, 0, 42, '125.0', 3, 'malgun.ttf', 4, '', 0, 'ENDTAB', 0, 'ENDSEC');
  g(0, 'SECTION', 2, 'BLOCKS', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  const lt = p => p.lt && g(6, p.lt);
  for (const p of prims) {
    if (p.t === 'line') { g(0, 'LINE', 8, p.layer); lt(p); g(10, real(p.a[0]), 20, real(p.a[1]), 30, '0.0', 11, real(p.b[0]), 21, real(p.b[1]), 31, '0.0'); }
    else if (p.t === 'poly') { g(0, 'POLYLINE', 8, p.layer); lt(p); g(66, 1, 10, '0.0', 20, '0.0', 30, '0.0', 70, 1); p.pts.forEach(([x, y]) => g(0, 'VERTEX', 8, p.layer, 10, real(x), 20, real(y), 30, '0.0')); g(0, 'SEQEND', 8, p.layer); }
    else if (p.t === 'arc') g(0, 'ARC', 8, p.layer, 10, real(p.c[0]), 20, real(p.c[1]), 30, '0.0', 40, real(p.r), 50, real(p.a1), 51, real(p.a2));
    else if (p.t === 'text') g(0, 'TEXT', 8, p.layer, 10, real(p.p[0]), 20, real(p.p[1]), 30, '0.0', 40, real(p.h), 1, dxfText(p.s), 50, real(p.rot), 7, 'STANDARD', 72, 1, 11, real(p.p[0]), 21, real(p.p[1]), 31, '0.0', 73, 2);
  }
  g(0, 'ENDSEC', 0, 'EOF'); return L.join('\r\n') + '\r\n';
}
/** planDXF(project, derived, 층id?) → {text, prims, expect} */
export function planDXF(project, d, floorId) {
  const { prims, floors } = planPrims(project, d, floorId), swings = floors.reduce((s, f) => s + f.walls.reduce((n, w) => n + w.openings.reduce((m, o) => m + (o.kind !== 'door' || isSlidingDoor(o) ? 0 : DOUBLE.test(o.style || '') ? 2 : 1), 0), 0), 0);
  const f0 = floors[0], t = f0 ? k => (f0.walls.find(w => w.face === k)?.thick || 0) / 2 : null;
  return { text: writeDXF(prims), prims, expect: { rooms: floors.reduce((s, f) => s + f.rooms.length, 0), swings,
    size: floors.length === 1 ? [f0.bbox.w + t('W') + t('E'), f0.bbox.h + t('N') + t('S')] : null } };
}

/* ---------- 문법 검사 ---------- */
const INT = c => (c >= 60 && c <= 79) || (c >= 170 && c <= 175), REAL = c => (c >= 10 && c <= 59) || (c >= 210 && c <= 239);
const NEED = { LINE: [8, 10, 20, 11, 21], POLYLINE: [8, 66, 70], VERTEX: [8, 10, 20], SEQEND: [], ARC: [8, 10, 20, 40, 50, 51], TEXT: [8, 10, 20, 40, 1], CIRCLE: [8, 10, 20, 40] };
/** 파일을 처음부터 다시 읽어 R12 규칙과 모델에 맞는지 본다 → [{id,title,ok,value}] */
export function checkDXF(text, expect = {}) {
  const res = [], add = (id, title, errs, okText) => res.push({ id, title, ok: !errs.length, value: errs.length ? errs.slice(0, 3).join(' / ') + (errs.length > 3 ? ` 외 ${errs.length - 3}건` : '') : okText });
  const lines = text.split(/\r\n|\n/); if (lines[lines.length - 1] === '') lines.pop();
  const long = lines.findIndex(l => l.length > 255), bad = lines.findIndex(l => /[^\x20-\x7e]/.test(l));
  add('ascii', '글자 코드', bad < 0 ? [] : [`${bad + 1}번째 줄에 ASCII 아닌 글자`], '전부 ASCII. 한글은 \\U+ 표기');
  add('len', '한 줄 길이(255자 이하)', long < 0 ? [] : [`${long + 1}번째 줄 ${lines[long].length}자`], `${lines.length.toLocaleString('ko-KR')}줄 모두 통과`);
  const tags = [], pe = []; if (lines.length % 2) pe.push('코드와 값의 짝이 안 맞음');
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const c = Number(lines[i]), v = lines[i + 1];
    if (!/^ *\d+$/.test(lines[i])) { pe.push(`${i + 1}번째 줄 코드가 숫자가 아님`); break; }
    if (INT(c) && !/^ *-?\d+$/.test(v)) pe.push(`${i + 2}번째 줄 정수 아님`);
    if (REAL(c) && !/^ *-?\d+(\.\d+)?$/.test(v)) pe.push(`${i + 2}번째 줄 실수 아님`);
    tags.push([c, v]);
  }
  add('pairs', '코드·값 짝과 숫자 형식', pe, `${tags.length.toLocaleString('ko-KR')}쌍`);
  const se = [], order = []; let open = null;
  tags.forEach(([c, v], i) => { if (c !== 0) return; if (v === 'SECTION') { if (open) se.push(open + ' 구역이 안 닫힘'); open = tags[i + 1]?.[1]; order.push(open); } else if (v === 'ENDSEC') { if (!open) se.push('짝 없는 ENDSEC'); open = null; } });
  if (open) se.push(open + ' 구역이 안 닫힘');
  if (order.join() !== 'HEADER,TABLES,BLOCKS,ENTITIES') se.push('구역 순서 ' + order.join('→'));
  const last = tags[tags.length - 1]; if (!last || last[0] !== 0 || last[1] !== 'EOF') se.push('끝에 EOF 없음');
  const vi = tags.findIndex(t => t[1] === '$ACADVER'); if (tags[vi + 1]?.[1] !== 'AC1009') se.push('버전이 R12(AC1009)가 아님');
  add('sections', '파일 뼈대', se, 'R12, 구역 4개, EOF 정상');
  // 표
  const names = { LAYER: new Set(), LTYPE: new Set(), STYLE: new Set() }, ne = [], ents = []; let sec = null, cur = null;
  tags.forEach(([c, v], i) => { if (c === 0) { cur = null; if (v === 'SECTION') sec = tags[i + 1]?.[1]; else if (v === 'ENDSEC') sec = null; else if (sec === 'TABLES' && names[v]) { const n = tags[i + 1]; if (n?.[0] === 2) { names[v].add(n[1]); if (!/^[A-Z0-9$_-]{1,31}$/.test(n[1])) ne.push('이름 규칙 위반 ' + n[1]); } } else if (sec === 'ENTITIES') ents.push(cur = { type: v, g: [] }); } else if (cur) cur.g.push([c, v]); });
  const get = (e, c) => e.g.find(t => t[0] === c)?.[1], num = (e, c) => Number(get(e, c)), ee = [], ref = [...ne]; let poly = null, n = 0;
  const polys = [];
  for (const e of ents) {
    if (!NEED[e.type]) { ee.push('R12에 안 쓰는 도형 ' + e.type); continue; }
    for (const c of NEED[e.type]) if (get(e, c) === undefined) ee.push(`${e.type}에 ${c}번 값 없음`);
    if (e.type === 'POLYLINE') { if (poly) ee.push('폴리선이 안 닫힘'); poly = { layer: get(e, 8), pts: [] }; } else if (e.type === 'VERTEX') { if (poly) poly.pts.push([num(e, 10), num(e, 20)]); else ee.push('떨어진 VERTEX'); }
    else if (e.type === 'SEQEND') { if (!poly) ee.push('떨어진 SEQEND'); else { if (poly.pts.length < 3) ee.push('점 3개 미만 폴리선'); polys.push(poly); } poly = null; } else if (poly) { ee.push('폴리선 안에 ' + e.type); poly = null; }
    if ((e.type === 'ARC' || e.type === 'CIRCLE') && !(num(e, 40) > 0)) ee.push('반지름 0 이하'); if (e.type === 'TEXT' && !(num(e, 40) > 0)) ee.push('글자 높이 0 이하');
    if (e.type === 'LINE' && num(e, 10) === num(e, 11) && num(e, 20) === num(e, 21)) ee.push('길이 0인 선');
    const la = get(e, 8), lt = get(e, 6), st = get(e, 7); if (la && !names.LAYER.has(la)) ref.push('없는 레이어 ' + la); if (lt && !names.LTYPE.has(lt)) ref.push('없는 선 종류 ' + lt); if (st && !names.STYLE.has(st)) ref.push('없는 글자 모양 ' + st);
    if (e.type !== 'VERTEX' && e.type !== 'SEQEND') n++;
  }
  if (poly) ee.push('폴리선이 안 닫힘'); if (!n) ee.push('그려진 도형 없음');
  add('entities', '도형 문법', ee, `도형 ${n.toLocaleString('ko-KR')}개`); add('refs', '레이어·선 종류 연결', ref, [...names.LAYER].filter(x => x !== '0').join(', '));
  // 모델 대조
  const on = (t, l) => ents.filter(e => e.type === t && get(e, 8) === l), me = [];
  if (expect.rooms != null) { const labels = on('TEXT', 'TEXT').length; if (labels < expect.rooms * 2) me.push(`방 이름 ${labels}개 < ${expect.rooms * 2}개`); }
  if (expect.swings != null && on('ARC', 'OPENING').length !== expect.swings) me.push(`문짝 ${on('ARC', 'OPENING').length}개, 모델은 ${expect.swings}개`);
  let val = '방·문 개수 일치';
  if (expect.size) { const p = polys.filter(q => q.layer === 'WALL').flatMap(q => q.pts); if (p.length) { const r = k => Math.max(...p.map(q => q[k])) - Math.min(...p.map(q => q[k])), s = [r(0), r(1)];
    if (s.some((v, i) => Math.abs(v - expect.size[i]) > .5)) me.push(`바깥 크기 ${s.join('×')}, 모델 ${expect.size.join('×')}`); else val += `, 바깥 크기 ${s.map(v => Math.round(v).toLocaleString('ko-KR')).join('×')}mm`; } }
  if (Object.keys(expect).length) add('model', '집 모델과 대조', me, val);
  return res;
}

/** 도형 목록 → 미리보기 SVG 문자열(흰 종이). 다른 도면이 없을 때 임시 시트로도 쓴다 */
export function primsSVG(prims, { w = 420, h = 297, pad = 14, scale } = {}) {
  if (!prims.length) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/></svg>`;
  const e = extents(prims), k = scale || Math.min((w - 2 * pad) / (e.x1 - e.x0), (h - 2 * pad) / (e.y1 - e.y0)), n = v => +v.toFixed(3);
  const px = x => n(w / 2 + (x - (e.x0 + e.x1) / 2) * k), py = y => n(h / 2 - (y - (e.y0 + e.y1) / 2) * k), q = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const col = { WALL: '#111', OPENING: '#075a8c', TEXT: '#111', DIM: '#a02020', CENTER: '#999' }, sw = { WALL: .35, OPENING: .2, DIM: .13, CENTER: .13, TEXT: .1 };
  const body = Object.keys(LAYERS).map(l => `<g fill="none" stroke="${col[l]}" stroke-width="${sw[l]}">` + (l === 'WALL' ? `<path fill="#d9d9d6" fill-rule="evenodd" d="${prims.filter(p => p.layer === l && p.t === 'poly').map(p => 'M' + p.pts.map(a => px(a[0]) + ' ' + py(a[1])).join('L') + 'Z').join('')}"/>` : prims.filter(p => p.layer === l).map(p => {
    const dash = p.lt === 'DASHED' ? ' stroke-dasharray="1.5 .8"' : l === 'CENTER' ? ' stroke-dasharray="4 .8 .6 .8"' : '';
    if (p.t === 'line') return `<line x1="${px(p.a[0])}" y1="${py(p.a[1])}" x2="${px(p.b[0])}" y2="${py(p.b[1])}"${dash}/>`;
    if (p.t === 'poly') return `<polygon points="${p.pts.map(a => px(a[0]) + ',' + py(a[1])).join(' ')}"/>`;
    if (p.t === 'arc') { const P = a => [px(p.c[0] + p.r * Math.cos(a * Math.PI / 180)), py(p.c[1] + p.r * Math.sin(a * Math.PI / 180))].join(' '); return `<path d="M${P(p.a1)}A${n(p.r * k)} ${n(p.r * k)} 0 0 0 ${P(p.a2)}"/>`; }
    const x = px(p.p[0]), y = py(p.p[1]); return `<text x="${x}" y="${y}" fill="${col[l]}" stroke="none" text-anchor="middle" dominant-baseline="central" font-size="${n(p.h * k)}"${p.rot ? ` transform="rotate(${-p.rot} ${x} ${y})"` : ''}>${q(p.s)}</text>`;
  }).join('')) + '</g>').join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="'IBM Plex Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;
}
/** 도면 모듈이 없을 때 쓰는 임시 시트 */
export function fallbackSheets(project, d) {
  return d.floors.filter(f => f.rooms.length).map((f, i) => { const { prims } = planPrims(project, d, f.id), e = extents(prims);
    const s = [50, 60, 75, 100, 150, 200, 300, 500].find(v => (e.x1 - e.x0) / v < 392 && (e.y1 - e.y0) / v < 269) || 1000;
    return { id: 'tmp-' + f.id, no: 'A-1' + String(i + 1).padStart(2, '0'), title: f.name + ' 평면도(간이)', scale: '1:' + s, w: 420, h: 297, svg: primsSVG(prims, { scale: 1 / s }) }; });
}
