// 엘리베이터 승강로 단면: 피트, 층마다 승강장 문, 카, 꼭대기 공간. 치수는 engine/lift.js 기준값, 업체 도면이 우선.
import { LW, AREA, C, sheet, line, rect, text, dimH, dimV, level, hatch, viewTitle, pickScale, scaleBar, table } from '../frame.js';
import { stackT, nf } from '../details/common.js';
import { LIFT, LIFT_NOTE, carBox } from '../../engine/lift.js';
const WALL = 200; // 피트·지붕 위 승강로 벽 두께(철근콘크리트 가정)
const pen = ({ X, Y, k }) => (u, z, w, h, o = {}) => rect(X(u), Y(z + h), w * k, h * k, { fill: o.fill || '#fff', w: o.w ?? LW.main }) + (o.h ? hatch({ x: X(u), y: Y(z + h), w: w * k, h: h * k }, o.h, { gap: o.gap || 2, w: 0.07, color: '#555' }) : '');
const con = { h: 'concrete', w: LW.main };
const span = (s, axis) => axis === 'x' ? { a: s.I.y, b: s.I.y + s.I.h, A: s.y, Bz: s.y + s.h, c: (() => { const q = carBox(s); return [q.y, q.y + q.h]; })() } : { a: s.I.x, b: s.I.x + s.I.w, A: s.x, Bz: s.x + s.w, c: (() => { const q = carBox(s); return [q.x, q.x + q.w]; })() };
/** 카 한 대. 옆에서 보면 바닥·천장·뒷벽, 천장에 매다는 줄 */
function car(box, T, c, z, dash) { const { X, Y } = T, H = LIFT.car.h; if (dash) return `<g>${rect(X(c[0]), Y(z + H + 120), (c[1] - c[0]) * T.k, (H + 220) * T.k, { fill: 'none', w: LW.thin, dash: 'dash' })}</g>`; return box(c[0], z - 100, c[1] - c[0], 100, { fill: '#cfcfcb' }) + box(c[0], z, c[1] - c[0], H, { fill: '#f4f4f2' }) + box(c[0], z + H, c[1] - c[0], 120, { fill: '#cfcfcb' }) + line(X(c[0]), Y(z), X(c[1]), Y(z + H), { w: LW.hair }) + line(X(c[1]), Y(z), X(c[0]), Y(z + H), { w: LW.hair }); }
/** 단면도가 승강로를 지나갈 때 덧그리는 것: 피트, 카, 지붕 위 승강로 */
export function liftCut(s, axis, T, st) {
  const box = pen(T), q = span(s, axis), w = q.b - q.a, { X, Y } = T; let o = box(q.a - WALL, s.pit - 200, w + 2 * WALL, 200, con) + box(q.a - WALL, s.pit, WALL, st - s.pit, con) + box(q.b, s.pit, WALL, st - s.pit, con) + box(q.a, s.pit, w, s.z0 - s.pit, { w: 0 });
  for (const u of [q.a + 60, q.b - 60]) o += line(X(u), Y(s.pit), X(u), Y(s.top - 100), { w: LW.hair, dash: 'center' });
  if (s.out) { const lo = s.roofZ - 60; o += box(q.a - WALL, lo, WALL, s.z1 - lo, con) + box(q.b, lo, WALL, s.z1 - lo, con) + box(q.a, lo, w, s.top - lo, { w: 0 }) + box(q.a - WALL, s.top, w + 2 * WALL, s.z1 - s.top, con); }
  return o + car(box, T, q.c, s.z0) + line(X((q.c[0] + q.c[1]) / 2), Y(s.z0 + LIFT.car.h + 120), X((q.c[0] + q.c[1]) / 2), Y(s.top - 60), { w: LW.thin }) + text(X((q.a + q.b) / 2), Y(s.pit + 420), `피트 ${nf(LIFT.pit)}`, { size: 1.9, mid: true, bg: true });
}
/** 승강로 단면 시트 */
export function liftSheet(project, d, s, B, no) {
  const axis = !s.side || 'NS'.includes(s.side) ? 'x' : 'y', q = span(s, axis), lo = s.side === 'N' || s.side === 'W', stub = 1300, a = q.a - (lo ? stub : 500), b = q.b + (lo ? 500 : stub), zlo = s.pit - 400, zhi = s.z1 + 300, twin = s.sides.length > 1;
  const n = pickScale(b - a, zhi - zlo, 170, AREA.h - 40, [30, 40, 50, 60, 80, 100, 125, 150]), k = C(n), w = (b - a) * k, ox = AREA.x + 48, oy = AREA.y + 6 + zhi * k, T = { k, X: u => ox + (u - a) * k, Y: z => oy - z * k }, { X, Y } = T, box = pen(T), W = q.b - q.a, base = B.ST ?? s.z0 - 130; let o = '';
  // 피트와 승강로 벽
  o += box(q.a - WALL, s.pit - 200, W + 2 * WALL, 200, con); for (const u of [q.a - WALL, q.b]) o += box(u, s.pit, WALL, s.z1 - s.pit, con); o += box(q.a - WALL, s.top, W + 2 * WALL, s.z1 - s.top, con);
  const ends = twin ? [true, false] : [lo];
  s.stops.forEach(({ f, doors }, i) => { for (const e of ends) { if (twin && !doors.some(v => (v.side === 'N' || v.side === 'W') === e)) continue; const u = e ? q.a - stub : q.b, x = e ? q.a - WALL : q.b, t = i ? B.joist || 210 : 200, h = doors[0]?.o.h || 2100;
      o += box(e ? u : u + WALL, f.z0 - stackT(i ? B.st1 : B.st0) - t, stub - WALL, t, con) + line(X(e ? u : u + WALL), Y(f.z0), X(e ? u + stub : u + stub), Y(f.z0), { w: LW.main });
      o += rect(X(x), Y(f.z0 + h), WALL * k, h * k, { fill: '#fff', w: LW.main }) + rect(X(e ? q.a - 55 : q.b + 10), Y(f.z0 + h), Math.max(.5, 45 * k), h * k, { fill: '#999', w: LW.thin }); // 승강장 문
    } });
  for (const u of [q.a + 60, q.b - 60]) o += line(X(u), Y(s.pit), X(u), Y(s.top - 100), { w: LW.hair, dash: 'center' });
  const last = s.stops.at(-1).f, m = (q.c[0] + q.c[1]) / 2; o += car(box, T, q.c, last.z0, true) + car(box, T, q.c, s.z0) + line(X(m), Y(s.z0 + LIFT.car.h + 120), X(m), Y(last.z0 - 100), { w: LW.thin }) + rect(X(m) - 3, Y(s.top) + 1, 6, 3, { w: LW.thin, fill: '#ddd' }); o += text(X(m), Y(s.z0 + 1050), '카', { size: 2.6, mid: true, bold: true, bg: true });
  if (s.out) o += line(X(a), Y(s.roofZ), X(q.a - WALL), Y(s.roofZ), { w: LW.main, dash: 'dash' }) + line(X(q.b + WALL), Y(s.roofZ), X(b), Y(s.roofZ), { w: LW.main, dash: 'dash' });
  // 치수·높이
  const xl = X(a) - 5, xr = X(b) + 3, zs = [s.pit, ...s.stops.map(v => v.f.z0), s.top].reverse(); for (let i = 0; i < zs.length - 1; i++) o += dimV(Y(zs[i]), Y(zs[i + 1]), xl, i === 0 ? `꼭대기 ${nf(zs[0] - zs[1])}` : i === zs.length - 2 ? `피트 ${nf(zs[i] - zs[i + 1])}` : nf(zs[i] - zs[i + 1]), { from: xl + 3 });
  o += dimV(Y(last.z0), Y(s.z0), xl - 7, `운행거리 ${nf(s.travel)}`, { from: xl }); s.stops.forEach(({ f }) => { o += level(xr + 3, Y(f.z0), `${f.name} 바닥 +${nf(f.z0)}`); }); if (s.out) o += level(xr + 3, Y(s.roofZ), `지붕 면 +${nf(s.roofZ)}`);
  const y = Y(s.pit - 200) + 6; o += dimH(X(q.a), X(q.b), y, nf(W), { from: y - 4 }); const ty = Math.min(AREA.y + AREA.h - 8, y + 14); o += viewTitle(ox + w / 2, ty, '엘리베이터 승강로 단면도', `1:${n}`) + scaleBar(ox + w / 2 + 40, ty + 1, k);
  const door = s.stops.flatMap(v => v.doors.map(e => e.o.w)), rows = [['정원·정격하중', `${LIFT.people}인승 ${LIFT.kg}kg`, '200kg 넘으면 공시가격이 높은 집은 고급주택 취득세 대상이 될 수 있어'], ['서는 층', `${s.stops.length}개 층`, '모든 층 같은 자리'], ['승강로 안쪽', `${nf(s.I.w)}×${nf(s.I.h)}`, `앱 기준 ${nf(LIFT.inner)} 이상`], ['카 안쪽(예)', `${nf(LIFT.car.w)}×${nf(LIFT.car.d)}×${nf(LIFT.car.h)}`, '3인승 제품 자료의 예'],
    ['피트 깊이', nf(LIFT.pit), '1층 바닥에서 아래로. 안쪽 방수'], ['꼭대기 높이', nf(LIFT.over), '맨 위층 바닥에서 위 천장 밑까지'], ['지붕 위로', s.out ? nf(s.out) : '안 나옴', s.out ? '지붕을 뚫는 둘레는 방수 상세 필요' : '-'], ['운행거리', nf(s.travel), s.travel > LIFT.travel ? '12,000 넘음. 주택용이 아니야' : '주택용은 12,000 이하'], ['승강장 문 구멍', door.length ? nf(Math.max(...door)) + ' 폭' : '-', `문이 열리는 폭은 ${nf(LIFT.door)} 안팎`], ['전원', `약 ${LIFT.kw}kW 전용 회로`, '단상 220V 제품과 3상 380V 제품이 있어']];
  const tx = 214, tb = table(tx, AREA.y + 14, [{ w: 26, label: '항목' }, { w: 34, label: '이 집', align: 'middle' }, { w: 335 - tx - 64, label: '기준·설명' }], rows, { size: 2.3 }); o += text(tx, AREA.y + 10, '승강로 치수', { size: 3.2, bold: true, anchor: 'start' }) + tb.svg;
  return sheet({ id: 'sec-lift', no, title: '승강로 단면도', scale: `1:${n}`, project, body: o, notes: [LIFT_NOTE, '승강로 벽은 카 레일과 문이 매달리는 구조물이다. 철근콘크리트나 철골 틀로 따로 계산하고, 나무 벽에 바로 달지 않는다.', '피트는 바닥과 벽을 한 번에 이어 붓고 안쪽을 방수한다. 지하수가 높으면 집수정을 둔다.', '승강장 문턱 높이는 바닥 마감이 끝난 면에 맞춘다. 구멍은 업체 도면대로 남긴다.', '설치 뒤 한국승강기안전공단 등 검사기관의 설치검사에 합격해야 탈 수 있다(승강기 안전관리법 제28조).', '승강로 안에는 엘리베이터와 상관없는 배관·전선을 넣지 않는 것으로 잡는다. 업체와 확인.'] });
}
