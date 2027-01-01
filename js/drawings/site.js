// 표지 A-001, 도면목록 A-002, 건축개요·면적표 A-003, 구적도 A-004~, 배치도 A-101.
// 거리·주차·건축선 계산은 법규 엔진(sitegeo.js, rules.js)과 같은 함수를 써서 화면과 도면 숫자가 같다.
import { LW, AREA, C, sheet, line, rect, poly, circle, text, loops, dimChain, northArrow, scaleBar, viewTitle, pickScale, textW, table, hatch } from './frame.js';
import { SYSTEMS, ROOM_TYPES, PYEONG, bboxOf } from '../core/model.js';
import { edgeGaps, houseRects, roadNeeds, effectiveSite, parkingSpots, convexInside, ptSeg, pointIn, sunNeed } from '../engine/sitegeo.js';
import { limits, coverageArea, parkingNeed, parkingLayout, permitPath } from '../engine/rules.js';
import { drainModel } from './sys/pipe.js';
import { Labels } from './sys/base.js';
import { downspouts } from './plans.js';
import { axonometric } from './axon.js';
import { topZ } from './elevations.js';
import { bld, unitSheets, floorUse, scaleText, POST } from './units.js';
import { useOf } from '../data/uses.js';
import { insetLoop, overlap, boxPts } from './geom.js';

const n0 = v => Math.round(v).toLocaleString('en-US'), a2 = v => (Math.round(v * 100) / 100).toFixed(2), py = v => (v / PYEONG).toFixed(1);
const has = v => v || '(미입력)';

/* ---------- A-001 표지 ---------- */
const unitNote = (p, d) => { const B = bld(p, d); return B.on ? ', ' + scaleText(B) : ''; };
/** 주차: 복합 건물은 필로티 칸을 먼저 세고 모자란 만큼 마당에 */
const carPlan = (p, d) => { const B = bld(p, d); if (!B.on) { const cars = parkingNeed(d.areas.gross); return { cars, stalls: parkingSpots(p, d, Math.max(1, cars)), under: [], put: parkingSpots(p, d, cars).length }; } const more = B.cars > B.stalls.length, stalls = more ? parkingLayout(p, d, B.cars).yard : []; return { cars: B.cars, stalls, under: B.stalls, put: stalls.length + B.stalls.length }; };
function cover(p, d) {
  const cx = AREA.x + AREA.w / 2, A = d.areas, t = (p.meta.name || '우리 집') + ' 신축공사', size = Math.min(12, 270 / textW(t, 1));
  let s = text(cx, 40, t, { size, bold: true }) + text(cx, 51, '건 축 설 계 도 서', { size: 5 }) + line(cx - 60, 56, cx + 60, 56, { w: LW.cut });
  s += axonometric(p, d, { x: 60, y: 68, w: 230, h: 130 });
  const cols = [{ w: 24 }, { w: 56 }, { w: 24 }, { w: 56 }], rows = [['대지위치', p.meta.address || '(주소 미입력)', '건축주', has(p.meta.owner)], ['용도지역', p.site.zone, '주용도', useOf(p).legal], ['대지면적', a2(A.site) + '㎡', '구조', SYSTEMS[p.house.system].label], ['건축면적', a2(A.building) + '㎡', '규모', `지상 ${A.floors}층` + unitNote(p, d)], ['연면적', `${a2(A.gross)}㎡ (${py(A.gross)}평)`, '최고높이', (topZ(d) / 1000).toFixed(2) + 'm']];
  s += table(cx - 80, 212, cols, rows, { size: 2.9, row: 8 }).svg;
  s += text(cx, 268, '이 도서는 건축주가 만든 검토용이다. 건축법 제23조에 따라 신고·허가용 설계도서는 원칙적으로 건축사가 작성한다.', { size: 2.5 }) + text(cx, 273, '건축사가 검토·수정하고 서명해야 제출과 시공에 쓸 수 있다.', { size: 2.5 });
  return sheet({ id: 'cover', no: 'A-001', title: '표지', scale: '', project: p, body: s });
}

/* ---------- A-002 도면목록 ---------- */
const FIELD = { A: '건축', D: '건축 상세', S: '구조', M: '기계·위생', P: '위생', E: '전기' };
function index(p, list) {
  let size = 2.7, row = 7; const rows = list.map((q, i) => [String(i + 1), q.no, q.title, FIELD[q.no[0]] || '기타', q.scale ? q.scale.replaceAll(':', '/') : '없음']), colsN = rows.length > 33 ? 2 : 1, per = Math.ceil(rows.length / colsN);
  row = Math.min(7, 236 / (per + 1)); size = Math.min(2.7, row * 0.45);
  const W = colsN === 2 ? 154 : 230, cols = [{ w: W * .07, label: '번호', align: 'middle' }, { w: W * .14, label: '도면번호', align: 'middle' }, { w: W * .49, label: '도면명' }, { w: W * .16, label: '분야', align: 'middle' }, { w: W * .14, label: '축척(A3)', align: 'middle' }];
  let s = viewTitle(AREA.x + AREA.w / 2, 24, '도면 목록표'); for (let c = 0; c < colsN; c++) s += table(colsN === 2 ? AREA.x + 3 + c * 160 : AREA.x + 45, 34, cols, rows.slice(c * per, (c + 1) * per), { size, row }).svg;
  return sheet({ id: 'index', no: 'A-002', title: '도면 목록표', project: p, body: s, notes: ['축척은 A3로 뽑았을 때 기준. 프린터 설정에서 "실제 크기(100%)"로 인쇄하고, 축척자 길이를 자로 재서 확인.', 'A3보다 작게 뽑으면 자로 재지 말고 적힌 치수를 쓴다.', '도면끼리 다르면 상세도 → 큰 축척 → 작은 축척 순으로 보고, 시공 전에 건축사에게 묻는다.', '구조·전기·가스·소방·정화조 도면은 해당 자격자 확인이 필요한 참고안.'] });
}

/* ---------- A-003 건축개요·면적표 ---------- */
function outline(p, d) {
  const s0 = p.site, A = d.areas, lim = limits(s0), eff = effectiveSite(s0), cov = coverageArea(d), { cars, put, under } = carPlan(p, d), B = bld(p, d), bcr = eff > 0 ? cov / eff * 100 : 0, far = eff > 0 ? A.gross / eff * 100 : 0, path = permitPath(p, d), F = p.house.finishes;
  const L = [{ w: 30, label: '구분', align: 'middle' }, { w: 118, label: '내용' }], roads = d.edges.filter(e => e.road).map(e => `${({ N: '북', S: '남', E: '동', W: '서' })[e.face]}측 폭 ${(e.road.width / 1000).toFixed(1)}m, 접한 길이 ${(e.len / 1000).toFixed(2)}m`).join(' / ') || '접한 도로 없음(확인 필요)';
  const rows = [['공사명', (p.meta.name || '우리 집') + ' 신축공사'], ['대지위치', p.meta.address || '(주소 미입력)'], ['지목', s0.landCategory], ['용도지역', s0.zone + (s0.district ? ` · ${s0.district}` : '')], ['도로', roads], ['대지면적', `${a2(A.site)}㎡ (${py(A.site)}평)` + (A.site - eff > 0.005 ? `, 건축선 후퇴 뺀 ${a2(eff)}㎡` : '')], ['주용도', useOf(p).legal], ['구조', SYSTEMS[p.house.system].label], ['규모', `지상 ${A.floors}층, 지하 없음` + unitNote(p, d)],
    ['건축면적', `${a2(cov)}㎡`], ['연면적', `${a2(A.gross)}㎡ (${py(A.gross)}평)`], ['건폐율', `${a2(bcr)}% (한도 ${lim.bcr}%${lim.byOrd.bcr ? ', 조례 입력값' : ', 법 상한. 조례 확인'})`], ['용적률', `${a2(far)}% (한도 ${lim.far}%${lim.byOrd.far ? ', 조례 입력값' : ', 법 상한. 조례 확인'})`], ['최고높이', `${(topZ(d) / 1000).toFixed(2)}m (지반면~지붕 바탕 꼭대기)`], ['주차', cars ? `법정 ${cars}대, 계획 ${put}대${under.length ? `(필로티 ${under.length}대)` : ''}${put < cars ? ' (자리 부족)' : ''}` : '의무 없음(시설면적 50㎡ 이하)'],
    ['급수·오수', `${s0.water} / ${s0.sewer}`], ['난방', F.heating], ['외벽·지붕 마감', `${F.ext} / ${F.roof}`], ['인허가', `${path.type} 대상으로 추정. 건축과 확인`]];
  let s = viewTitle(AREA.x + 80, 24, '건축 개요'); const t1 = table(AREA.x + 5, 33, L, rows, { size: 2.6, row: 8.2 }); s += t1.svg;
  const x = AREA.x + 167, R = [{ w: 40, label: '층', align: 'middle' }, { w: 38, label: '바닥면적(㎡)', align: 'end' }, { w: 30, label: '평', align: 'end' }, { w: 40, label: '용도', align: 'middle' }];
  const t2 = table(x, 33, R, [...d.floors.map(f => [f.name, a2(f.area), py(f.area), floorUse(p, d, f)]), ['합계(연면적)', a2(A.gross), py(A.gross), '']], { size: 2.6, row: 7 }); s += viewTitle(x + 74, 24, '층별 면적표') + t2.svg;
  if (B.on) { const S = B.sum, y = 33 + t2.h + 20, own = B.units.filter(u => u.kind !== 'common'); s += viewTitle(x + 74, y - 9, '세대 개요') + table(x, y, [{ w: 30, label: '호수', align: 'middle' }, { w: 40, label: '쓰임', align: 'middle' }, { w: 39, label: '전용면적(㎡)', align: 'end' }, { w: 39, label: '방·욕실', align: 'middle' }], [...own.map(u => [u.name, u.kind === 'home' ? '주택' : '가게·사무실', a2(u.net), u.kind === 'home' ? `방 ${u.beds}, 욕실 ${u.baths}` : '-']), ['공용', '계단·복도', a2(S.commonArea), '-'], ...(B.piloti.area > 1 ? [['필로티', '주차(연면적 제외)', a2(B.piloti.area), `기둥 ${B.posts.length}개`]] : [])], { size: 2.5, row: Math.min(6.4, 150 / (own.length + 3)) }).svg; }
  else { const rooms = d.floors.flatMap(f => f.rooms.filter(r => !ROOM_TYPES[r.type]?.noArea).map(r => [f.name, r.name, `${n0(r.w)}×${n0(r.h)}`, a2(r.area), py(r.area)])), y3 = 33 + t2.h + 20, row = Math.min(6.4, (AREA.y + AREA.h - y3 - 4) / (rooms.length + 2));
  s += viewTitle(x + 74, y3 - 9, '실별 면적표') + table(x, y3, [{ w: 18, label: '층', align: 'middle' }, { w: 46, label: '방 이름' }, { w: 38, label: '가로×세로(mm)', align: 'middle' }, { w: 25, label: '면적(㎡)', align: 'end' }, { w: 21, label: '평', align: 'end' }], [...rooms, ['', '합계', '', a2(d.floors.flatMap(f => f.rooms).filter(r => !ROOM_TYPES[r.type]?.noArea).reduce((a, r) => a + r.area, 0)), '']], { size: Math.min(2.5, row * 0.43), row }).svg; }
  return sheet({ id: 'outline', no: 'A-003', title: '건축개요·면적표', project: p, body: s, notes: ['면적은 벽 중심선으로 둘러싼 넓이(건축법 시행령 제119조 방식).', '건축면적에는 처마가 벽 중심선에서 1m 넘게 나간 경우 넘은 부분을 더했다. 외벽이 단열재로 두꺼운 집은 산정 기준선이 달라질 수 있어 건축사 확인.', '대지면적은 입력한 경계 기준. 지적측량 성과로 바꿔 넣어야 확정된다.', '건폐율·용적률 한도는 시·군 조례가 더 낮을 수 있다. 토지이용계획확인서와 조례로 확인.', '최고높이는 평평한 지반을 가정. 경사지는 가중평균 지표면으로 다시 계산.', ...(B.on ? ['주차 대수는 세대 수와 가게 넓이로 잡은 값. 시·군·구 주차장 조례가 더 많이 요구할 수 있어 허가 전에 확인.', '세대별 전용·공용 면적은 A-003-2. 필로티는 연면적에서 뺐다.'] : ['주차 대수는 주차장법 시행령 별표 1(50㎡ 초과 150㎡ 이하 1대, 150㎡ 초과는 100㎡마다 1대 추가) 기준, 2026-12-30 확인. 조례가 다를 수 있다.', '실별 면적 합계는 방이 겹치면 연면적과 다를 수 있다.'])] });
}

/* ---------- A-004 구적도 ---------- */
const ALPHA = i => String.fromCharCode(65 + i % 26) + (i >= 26 ? Math.floor(i / 26) : '');
function measure(p, d) {
  const T = (rs, pre = '') => rs.map((r, i) => ({ ...r, tag: pre + ALPHA(i), area: r.w * r.h / 1e6 })), sets = [{ name: '건축면적', rects: T(d.footprint), sum: d.areas.building }, ...d.floors.filter(f => f.rooms.length).map(f => ({ name: f.name + ' 바닥면적', rects: T(f.rects), sum: f.area, voids: f.rooms.filter(r => ROOM_TYPES[r.type]?.noArea) }))];
  const out = [], P = p.site.poly, bs = bboxOf(P.map(q => ({ x: q[0], y: q[1], w: 0, h: 0 })));
  // 첫 장: 대지 구적(좌표법) + 건축면적, 다음 장부터 층별 2개씩
  const siteCell = (x, y, w, h) => {
    const n = pickScale(bs.w, bs.h, w - 34, h * 0.52 - 26, [50, 100, 150, 200, 250, 300, 400, 500, 600, 1000]), k = C(n), ox = x + (w - bs.w * k) / 2 - bs.x * k, oy = y + 22 + (h * 0.52 - 26 - bs.h * k) / 2 - bs.y * k, Q = P.map(q => [ox + q[0] * k, oy + q[1] * k]);
    let s = viewTitle(x + w / 2, y + 6, '대지 구적도', '1:' + n) + poly(Q, { w: LW.cut, fill: '#f4f4f1' }); const c = Q.reduce((a, q) => [a[0] + q[0] / Q.length, a[1] + q[1] / Q.length], [0, 0]);
    Q.forEach((q, i) => { const z = Q[(i + 1) % Q.length], m = [(q[0] + z[0]) / 2, (q[1] + z[1]) / 2], v = [q[0] - c[0], q[1] - c[1]], l = Math.hypot(...v) || 1, u = d.edges[i].outward; s += circle(...q, 0.7, { fill: '#000', w: LW.hair }) + text(q[0] + v[0] / l * 4, q[1] + v[1] / l * 4, String(i + 1), { size: 2.6, bold: true, mid: true }); let a = Math.atan2(z[1] - q[1], z[0] - q[0]) * 180 / Math.PI; if (a > 89 || a < -91) a += 180; s += text(m[0] + u[0] * 2.8, m[1] + u[1] * 2.8, (d.edges[i].len / 1000).toFixed(2), { size: 2.3, rot: a }); });
    s += text(c[0], c[1], a2(d.areas.site) + '㎡', { size: 3.2, bold: true, mid: true });
    let sum = 0; const rows = P.map((q, i) => { const z = P[(i + 1) % P.length], v = (q[0] * z[1] - z[0] * q[1]) / 1e6; sum += v; return [String(i + 1), (q[0] / 1000).toFixed(3), (q[1] / 1000).toFixed(3), v.toFixed(3)]; }); rows.push(['', '', '합계 ÷ 2', (Math.abs(sum) / 2).toFixed(2)]);
    return s + table(x + (w - 112) / 2, y + h * 0.56, [{ w: 16, label: '점', align: 'middle' }, { w: 32, label: 'X(m)', align: 'end' }, { w: 32, label: 'Y(m)', align: 'end' }, { w: 32, label: 'X₁Y₂-X₂Y₁', align: 'end' }], rows, { size: 2.3, row: Math.min(6, h * 0.42 / (rows.length + 1)) }).svg;
  };
  const cell = (g, x, y, w, h) => {
    const b = bboxOf(g.rects), n = pickScale(b.w, b.h, w - 34, h * 0.52 - 26, [50, 100, 150, 200, 250, 300]), k = C(n), ox = x + (w - b.w * k) / 2 - b.x * k + 4, oy = y + 26 + (h * 0.52 - 26 - b.h * k) / 2 - b.y * k; let s = viewTitle(x + w / 2, y + 6, g.name + ' 산출', '1:' + n);
    for (const r of g.rects) { const q = [ox + r.x * k, oy + r.y * k, r.w * k, r.h * k]; s += rect(...q, { fill: '#f4f4f1', w: LW.main }) + line(q[0], q[1], q[0] + q[2], q[1] + q[3], { w: LW.hair, color: '#999' }) + circle(q[0] + q[2] / 2, q[1] + q[3] / 2, 3, { fill: '#fff', w: LW.thin }) + text(q[0] + q[2] / 2, q[1] + q[3] / 2, r.tag, { size: 2.8, bold: true, mid: true }); }
    for (const v of g.voids || []) s += rect(ox + v.x * k, oy + v.y * k, v.w * k, v.h * k, { fill: '#fff', w: LW.thin, dash: 'hidden' }) + text(ox + (v.x + v.w / 2) * k, oy + (v.y + v.h / 2) * k, '제외', { size: 2.2, mid: true });
    const X = [...new Set(g.rects.flatMap(r => [r.x, r.x + r.w]))].map(v => ox + v * k), Y = [...new Set(g.rects.flatMap(r => [r.y, r.y + r.h]))].map(v => oy + v * k); s += dimChain('h', X, oy + b.y * k - 5, null, { k, from: oy + b.y * k }) + dimChain('v', Y, ox + b.x * k - 5, null, { k, from: ox + b.x * k });
    const rows = g.rects.map(r => [r.tag, `${(r.w / 1000).toFixed(3)} × ${(r.h / 1000).toFixed(3)}`, r.area.toFixed(3)]); const cut = g.rects.reduce((a, r) => a + r.area, 0) - g.sum; if (cut > 0.005) rows.push(['', '뚫린 부분(오픈) 제외', '-' + cut.toFixed(3)]); rows.push(['', '합계', g.sum.toFixed(2)]);
    return s + table(x + (w - 112) / 2, y + h * 0.56, [{ w: 16, label: '기호', align: 'middle' }, { w: 62, label: '계산(m)', align: 'middle' }, { w: 34, label: '면적(㎡)', align: 'end' }], rows, { size: 2.3, row: Math.min(6, h * 0.42 / (rows.length + 1)) }).svg;
  };
  const cells = [siteCell, ...sets.map(g => (...b) => cell(g, ...b))], notes = ['가로×세로로 나눠 계산한 면적 근거. 벽 중심선 기준.', '대지는 꼭짓점 좌표로 계산(신발끈 공식: 이웃 점끼리 엇갈려 곱해 더한 뒤 반으로 나눔).', '대지 좌표는 입력값. 경계복원측량 성과도의 좌표로 확정.', '처마가 1m 넘게 나온 부분이 있으면 건축면적은 건축개요의 값을 따른다.'];
  for (let i = 0; i < cells.length; i += 2) { const n = out.length; out.push(sheet({ id: 'measure-' + (n + 1), no: 'A-' + String(4 + n).padStart(3, '0'), title: '면적 산출도' + (cells.length > 2 ? ` ${n + 1}` : ''), scale: '표기 참조', project: p, body: cells.slice(i, i + 2).map((f, j) => f(AREA.x + j * 162, AREA.y, 156, AREA.h)).join('') + line(AREA.x + 159, AREA.y + 4, AREA.x + 159, AREA.y + AREA.h - 4, { w: LW.hair }), notes })); }
  return out;
}

/* ---------- A-101 배치도 ---------- */
/** 배치도에 놓이는 외부 시설(대지 좌표 mm). 토목·물량 쪽에서도 쓸 수 있게 공개 */
export function sitePlan(p, d) {
  const s = p.site, hp = p.house.pos, S = q => [q[0] + hp.x, q[1] + hp.y], { walls, eaves } = houseRects(p, d), houseP = eaves.map(r => boxPts(r.x, r.y, r.w, r.h)), { cars, stalls, under } = carPlan(p, d), road = d.edges.find(e => e.road) || null;
  const eb = bboxOf(eaves), dr = (() => { try { return drainModel(p, d); } catch { return null; } })(), septicOn = /정화조|오수처리|개인/.test(s.sewer), pits = (dr?.pits || []).map(q => ({ no: q.no, end: q.end, at: S(q.xy) })).filter(q => !q.end || (pointIn(q.at, s.poly) && !stalls.some(k => overlap(boxPts(q.at[0] - 300, q.at[1] - 300, 600, 600), k)))), end = pits[pits.length - 1]?.at || [eb.x - 1500, eb.y + eb.h / 2];
  let septic = null; const gapL = edgeGaps(p, d).filter(g => g?.wall?.p).map(g => [g.wall.p, g.wall.q]); if (septicOn) { // 이격거리 치수선 자리는 되도록 비운다
    let best = null; const fit = (x, y, w, h) => { const b = boxPts(x, y, w, h), g = boxPts(x - 300, y - 300, w + 600, h + 600); return convexInside(g, s.poly) && !houseP.some(q => overlap(boxPts(x - 500, y - 500, w + 1000, h + 1000), q)) && !stalls.some(q => overlap(g, q)) && !pits.some(q => overlap(b, boxPts(q.at[0] - 400, q.at[1] - 400, 800, 800))) ? b : null; };
    for (const [w, h] of [[2600, 1500], [1500, 2600]]) for (let x = end[0] - 14000; x < end[0] + 14000; x += 250) for (let y = end[1] - 14000; y < end[1] + 14000; y += 250) { const c = Math.hypot(x + w / 2 - end[0], y + h / 2 - end[1]) + (gapL.some(g => crosses(...g, boxPts(x - 200, y - 200, w + 400, h + 400))) ? 2500 : 0); if (best && c >= best.c) continue; const b = fit(x, y, w, h); if (b) best = { c, b, x, y, w, h }; } septic = best; }
  // 빗물: 처마 밖 300mm를 도는 관과 네 모서리 받이 → 도로 쪽으로
  const W = bboxOf(walls), wallP = walls.map(r => boxPts(r.x, r.y, r.w, r.h)), g = { w: eb.x - 300, n: eb.y - 300, e: eb.x + eb.w + 300, s: eb.y + eb.h + 300 }, ringOf = () => [[g.w, g.n], [g.e, g.n], [g.e, g.s], [g.w, g.s]];
  for (let i = 0; i < 40 && !convexInside(boxPts(g.w - 150, g.n - 150, g.e - g.w + 300, g.s - g.n + 300), s.poly); i++) { g.w = Math.min(g.w + 50, W.x - 150); g.n = Math.min(g.n + 50, W.y - 150); g.e = Math.max(g.e - 50, W.x + W.w + 150); g.s = Math.max(g.s - 50, W.y + W.h + 150); } // 좁은 땅: 처마 안쪽으로 당긴다
  const ring = ringOf(), bad = (a, b, own) => stalls.some(q => crosses(a, b, q)) || (!own && septic && crosses(a, b, septic.b)) || wallP.some(q => crosses(a, b, q));
  const outlet = (from, own) => { // 주차칸·집을 비켜 도로 경계까지 가는 가장 짧은 직선
    let best = null; for (let i = 0; i <= 60; i++) { const t = .02 + .96 * i / 60, to = [road.a[0] + (road.b[0] - road.a[0]) * t, road.a[1] + (road.b[1] - road.a[1]) * t], L = Math.hypot(to[0] - from[0], to[1] - from[1]) + (bad(from, to, own) ? 1e6 : 0); if (!best || L < best.L) best = { pts: [from, to], L }; }
    const f = ptSeg(from, road.a, road.b); return !bad(from, f.q, own) ? { pts: [from, f.q], L: f.d } : best; };
  const around = from => { // 집에 막히면 집 모서리를 돌아서 나간다
    const direct = outlet(from, true); if (direct.L < 1e6) return direct; let best = direct; const seg = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) + (bad(a, b, true) ? 1e6 : 0), via = ring.map((q, i) => { const c = boxPts(W.x, W.y, W.w, W.h)[i]; return [(q[0] + c[0]) / 2, (q[1] + c[1]) / 2]; });
    for (const c of via) { const o = outlet(c, true), L = seg(from, c) + o.L; if (L < best.L) best = { pts: [from, ...o.pts], L }; for (const e of via) if (e !== c) { const o2 = outlet(e, true), L2 = seg(from, c) + seg(c, e) + o2.L; if (L2 < best.L) best = { pts: [from, c, ...o2.pts], L: L2 }; } } return best; };
  const rain = road ? ring.map(q => outlet(q)).sort((a, b) => a.L - b.L)[0] : null, src = septic ? [septic.x + septic.w / 2, septic.y + septic.h / 2] : end, sewer = road ? around(src) : null;
  const spouts = d.roofs.flatMap(r => downspouts(r)).map(S), bo = dr?.fx.flatMap(x => x.list).find(q => q.type === 'boiler'), wIn = bo ? S([bo.x, bo.y]) : [walls[0].x + walls[0].w / 2, walls[0].y + walls[0].h / 2]; let water = null; if (road && s.water === '상수도') { const f = ptSeg(wIn, road.a, road.b).q; water = { from: f, to: wIn }; }
  let well = null; if (s.water !== '상수도') { let best = null; const bb = bboxOf(s.poly.map(q => ({ x: q[0], y: q[1], w: 0, h: 0 }))); for (let x = bb.x; x < bb.x + bb.w; x += 500) for (let y = bb.y; y < bb.y + bb.h; y += 500) { const b = boxPts(x - 1200, y - 1200, 2400, 2400); if (!convexInside(b, s.poly) || houseP.some(q => overlap(b, q)) || stalls.some(q => overlap(b, q))) continue; const c = Math.hypot(x - src[0], y - src[1]); if (!best || c > best.c) best = { c, at: [x, y] }; } well = best; }
  return { walls, eaves, stalls, under, cars, road, pits, end, septic, ring, rain, sewer, spouts, water, well, S };
}
const midLast = a => { const p = a[a.length - 2], q = a[a.length - 1]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
const crosses = (a, b, q) => { for (let i = 0; i <= 40; i++) { const x = a[0] + (b[0] - a[0]) * i / 40, y = a[1] + (b[1] - a[1]) * i / 40; if (overlap(boxPts(x - 50, y - 50, 100, 100), q)) return true; } return false; };

/** 두 점 사이 치수(비스듬해도 됨) */
function dimA(a, b, label, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.8) return ''; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let g = Math.atan2(u[1], u[0]) * 180 / Math.PI; if (g > 80) g -= 180; if (g < -100) g += 180; const r = g * Math.PI / 180, up = [Math.sin(r), -Math.cos(r)], m = [(a[0] + b[0]) / 2 + up[0] * .8, (a[1] + b[1]) / 2 + up[1] * .8];
  const tk = q => line(q[0] - (u[0] - u[1]) * .75, q[1] - (u[1] + u[0]) * .75, q[0] + (u[0] - u[1]) * .75, q[1] + (u[1] + u[0]) * .75, { w: LW.main });
  return line(...a, ...b, { w: LW.hair, color: o.color }) + tk(a) + tk(b) + (label ? text(m[0], m[1], label, { size: o.size || 2.3, rot: g, bg: true, bold: o.bold }) : '');
}

function layout(p, d) {
  const s0 = p.site, P = s0.poly, G = sitePlan(p, d), B = bld(p, d), needs = roadNeeds(s0), LX = 62; // LX=오른쪽 범례 폭
  const ext = P.concat(d.edges.filter(e => e.road).flatMap(e => [e.a, e.b].map(q => [q[0] + e.outward[0] * e.road.width, q[1] + e.outward[1] * e.road.width]))), b = bboxOf(ext.map(q => ({ x: q[0], y: q[1], w: 0, h: 0 }))), aw = AREA.w - LX - 8, ah = AREA.h - 22, m = 13;
  const n = pickScale(b.w, b.h, aw - 2 * m, ah - 2 * m, [50, 100, 150, 200, 250, 300, 400, 500, 600, 1000]), k = C(n), ox = AREA.x + (aw - b.w * k) / 2 - b.x * k, oy = AREA.y + (ah - b.h * k) / 2 - b.y * k, V = q => [ox + q[0] * k, oy + q[1] * k], VV = a => a.map(V), lab = new Labels({ x: AREA.x, y: AREA.y, w: aw, h: ah });
  let s = '', top = '';
  for (const e of d.edges) { // 도로·이웃 땅
    const u = e.outward, off = w => [[e.a[0] + u[0] * w, e.a[1] + u[1] * w], [e.b[0] + u[0] * w, e.b[1] + u[1] * w]], mid = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]; let g = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180 / Math.PI; if (g > 80) g -= 180; if (g < -100) g += 180;
    const dirv = [(e.b[0] - e.a[0]) / e.len, (e.b[1] - e.a[1]) / e.len], put = V([mid[0] - dirv[0] * e.len * .28, mid[1] - dirv[1] * e.len * .28]);
    if (e.road) { const w = e.road.width, far = off(w), c = off(w / 2), nd = needs.find(r => r.edge === e.index); s += poly(VV([e.a, e.b, far[1], far[0]]), { fill: '#ececea', stroke: 'none' }) + line(...V(far[0]), ...V(far[1]), { w: LW.thin }) + line(...V(c[0]), ...V(c[1]), { w: LW.hair, dash: 'center', color: '#777' });
      const h = w / 2 * k; top += text(put[0] + u[0] * Math.max(7.5, h * 1.3), put[1] + u[1] * Math.max(7.5, h * 1.3), `도로 폭 ${(w / 1000).toFixed(1)}m`, { size: 2.8, bold: true, rot: g, bg: true });
      const z = [mid[0] + dirv[0] * e.len * .42, mid[1] + dirv[1] * e.len * .42]; top += dimA(V(z), V([z[0] + u[0] * w, z[1] + u[1] * w]), n0(w));
      if (nd?.retreat > 0) { const r = off(-nd.retreat); s += line(...V(r[0]), ...V(r[1]), { w: LW.main, dash: 'dash' }); const q = V([(r[0][0] * 3 + r[1][0]) / 4, (r[0][1] * 3 + r[1][1]) / 4]); lab.add(q[0], q[1], `건축선(후퇴 ${n0(nd.retreat)})`, { size: 2.2, pri: 6, bg: true }); }
    } else { top += text(put[0] + u[0] * 9, put[1] + u[1] * 9, '인접 대지', { size: 2.5, rot: g, fill: '#555' });
      if (e.face === 'N' && /전용주거|일반주거/.test(s0.zone)) { const r = off(-sunNeed(topZ(d))); s += line(...V(r[0]), ...V(r[1]), { w: LW.thin, dash: 'dash' }); const q = V([(r[0][0] + r[1][0] * 3) / 4, (r[0][1] + r[1][1] * 3) / 4]); lab.add(q[0], q[1], `정북 일조 ${n0(sunNeed(topZ(d)))}`, { size: 2.1, pri: 5, bg: true }); } }
    const a = V(e.a), z = V(e.b), o = 4.5; lab.seg([a[0] + u[0] * o, a[1] + u[1] * o], [z[0] + u[0] * o, z[1] + u[1] * o], 3); top += line(a[0] + u[0], a[1] + u[1], a[0] + u[0] * (o + .8), a[1] + u[1] * (o + .8), { w: LW.hair }) + line(z[0] + u[0], z[1] + u[1], z[0] + u[0] * (o + .8), z[1] + u[1] * (o + .8), { w: LW.hair }) + dimA([a[0] + u[0] * o, a[1] + u[1] * o], [z[0] + u[0] * o, z[1] + u[1] * o], n0(e.len));
  }
  // 집: 처마선(점선) + 외벽 바깥면
  const hatchLoops = d.footprintLoops.map(l => insetLoop(l, -houseRects(p, d).half).map(G.S)); for (const r of d.roofs) s += loops(r.loops.map(l => VV(l.map(G.S))), { w: LW.thin, dash: 'hidden' });
  s += loops(hatchLoops.map(VV), { fill: '#fff', stroke: 'none' }) + d.footprint.map(r => { const q = VV(boxPts(r.x, r.y, r.w, r.h).map(G.S)); return hatch(q, 'plain', { gap: 2.2, color: '#bdbdb8' }); }).join('') + loops(hatchLoops.map(VV), { w: 0.6 });
  for (const w of G.walls) { const q = V([w.x, w.y]); lab.block(q[0], q[1], q[0] + w.w * k, q[1] + w.h * k); }
  const big = d.footprint.reduce((m, r) => r.w * r.h > m.w * m.h ? r : m), bc = V(G.S([big.x + big.w / 2, big.y + big.h / 2])); [[B.on ? '신축 건물' : '신축 주택', 3.6, 1], [`${SYSTEMS[p.house.system].label}, 지상 ${d.areas.floors}층${unitNote(p, d)}`, 2.4], [`건축면적 ${a2(d.areas.building)}㎡`, 2.4], [`1층 바닥 GL+${n0(p.house.foundation.height)}`, 2.4]].forEach(([t, z, bo], i) => top += text(bc[0], bc[1] - 5 + i * 4, t, { size: z, bold: !!bo, bg: true, mid: true }));
  for (const t of G.under) { const q = V(G.S([t.box.x, t.box.y])), w = t.box.w * k, h = t.box.h * k; s += rect(q[0], q[1], w, h, { w: LW.thin, dash: 'hidden', fill: '#fff' }) + text(q[0] + w / 2, q[1] + h / 2, 'P', { size: Math.min(3, Math.min(w, h) * .5), bold: true, mid: true, fill: '#555' }); }
  for (const c of B.posts) { const q = V(G.S([c[0] - POST / 2, c[1] - POST / 2])); s += rect(q[0], q[1], POST * k, POST * k, { fill: '#555', w: LW.hair }); }
  // 현관
  for (const w of d.floors[0].walls) if (w.ext) for (const o of w.openings) if (o.kind === 'door') { const u = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[w.face], at = w.dir === 'h' ? [o.x, w.at] : [w.at, o.y], q = V(G.S(at)), e = houseRects(p, d).half * k + .6, tip = [q[0] + u[0] * e, q[1] + u[1] * e], v = [-u[1], u[0]]; top += poly([tip, [tip[0] + u[0] * 3 + v[0] * 1.6, tip[1] + u[1] * 3 + v[1] * 1.6], [tip[0] + u[0] * 3 - v[0] * 1.6, tip[1] + u[1] * 3 - v[1] * 1.6]], { fill: '#000', w: LW.hair }); lab.dot(tip[0] + u[0] * 1.5, tip[1] + u[1] * 1.5, 2); lab.add(tip[0] + u[0] * 2, tip[1] + u[1] * 2, /현관/.test(o.style) ? '현관' : o.style === '유리문' ? B.of.get(w.rooms.find(Boolean))?.name || '가게' : '출입문', { size: 2.4, bold: true, pri: 9, bg: true }); }
  // 배관
  const pipe = (a, o, c) => { const q = VV(a); q.slice(1).forEach((z, i) => lab.seg(q[i], z, .5)); return poly(q, { close: false, w: LW.main, dash: o, color: c }); }, CS = { sew: '#7a4a12', rain: '#1b5f8a', wat: '#1f7a3a' };
  s += poly(VV(G.ring), { w: LW.thin, color: CS.rain, dash: 'dash' }); VV(G.ring).forEach((q, i, a) => { const z = a[(i + 1) % 4]; lab.seg(q, z, .4); s += rect(q[0] - 1.3, q[1] - 1.3, 2.6, 2.6, { w: LW.thin, fill: '#fff', color: CS.rain }) + line(q[0] - 1.3, q[1], q[0] + 1.3, q[1], { w: LW.hair, color: CS.rain }); }); if (G.rain) { s += pipe(G.rain.pts, 'dash', CS.rain); const q = V(midLast(G.rain.pts)); lab.add(...q, '빗물 → 도로 측구', { size: 2.1, pri: 4, bg: true, fill: CS.rain }); }
  if (G.pits.length) { s += pipe(G.pits.map(q => q.at), null, CS.sew); if (G.septic) s += pipe([G.end, [G.septic.x + G.septic.w / 2, G.septic.y + G.septic.h / 2]], null, CS.sew); }
  if (G.sewer) { s += pipe(G.sewer.pts, null, CS.sew); const q = V(midLast(G.sewer.pts)); lab.add(...q, G.septic ? '정화 처리수 → 방류' : '오수 → 공공하수관', { size: 2.1, pri: 4, bg: true, fill: CS.sew }); }
  G.pits.forEach(q => { const z = V(q.at); s += circle(...z, 1.3, { w: LW.thin, fill: '#fff', color: CS.sew }); lab.dot(...z, 1.5); });
  if (G.septic) { const q = V([G.septic.x, G.septic.y]), w = G.septic.w * k, h = G.septic.h * k; s += rect(q[0], q[1], w, h, { w: LW.main, fill: '#f3eee4', color: CS.sew }) + ['정화조', '(위치 협의)'].map((t, i) => text(q[0] + w / 2 + (w > h ? 0 : i * 3.4 - 1.7), q[1] + h / 2 + (w > h ? i * 3.4 - 1.7 : 0), t, { size: Math.min(i ? 2.1 : 2.6, Math.max(w, h) * .92 / textW(t, 1)), bold: !i, mid: true, rot: w > h ? 0 : -90, fill: CS.sew })).join(''); lab.block(q[0], q[1], q[0] + w, q[1] + h); }
  if (G.water) { s += pipe([G.water.from, G.water.to], 'dot', CS.wat); const q = V(G.water.from), u = G.road.outward, z = [q[0] - u[0] * 3, q[1] - u[1] * 3]; s += rect(z[0] - 1.4, z[1] - 1.4, 2.8, 2.8, { w: LW.thin, fill: '#fff', color: CS.wat }) + text(z[0], z[1], 'M', { size: 1.8, mid: true, fill: CS.wat }); lab.dot(...z, 1.6); lab.add(...z, '수도계량기', { size: 2.1, pri: 5, bg: true, fill: CS.wat, r: 2 }); }
  if (G.well) { const z = V(G.well.at); s += circle(...z, 2, { w: LW.main, fill: '#fff', color: CS.wat }) + text(...z, 'W', { size: 2.2, mid: true, fill: CS.wat }); lab.dot(...z, 2.3); lab.add(...z, ['지하수 관정', '(위치 협의)'], { size: 2.2, pri: 7, r: 2.4, bg: true, fill: CS.wat }); }
  // 주차
  G.stalls.forEach((q, i) => { const Q = VV(q), c = [(Q[0][0] + Q[2][0]) / 2, (Q[0][1] + Q[2][1]) / 2], L1 = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), L2 = Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]), v = L1 > L2 ? [Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]] : [Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]]; let g = Math.atan2(v[1], v[0]) * 180 / Math.PI; if (g > 0.5 || g < -91) g -= 180; if (g < -179) g += 180;
    s += poly(Q, { w: LW.main, fill: '#fafaf8' }); const nn = [Math.sin(g * Math.PI / 180), -Math.cos(g * Math.PI / 180)]; top += text(c[0] + nn[0] * .4, c[1] + nn[1] * .4, `주차 ${i + 1}`, { size: 2.6, bold: true, rot: g }) + text(c[0] - nn[0] * 3, c[1] - nn[1] * 3, Math.min(L1, L2) / k > 2200 ? '2.5×5.0m' : '2.0×6.0m', { size: 2.1, rot: g }); const xs = Q.map(a => a[0]), ys = Q.map(a => a[1]); lab.block(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)); });
  s += poly(VV(P), { w: 0.6, dash: 'site' }); P.forEach(q => { s += circle(...V(q), 0.9, { fill: '#fff', w: LW.main }); }); P.forEach((q, i) => lab.seg(V(q), V(P[(i + 1) % P.length]), .8));
  // 이격거리(외벽 바깥면 → 경계 최단)
  const gaps = edgeGaps(p, d); gaps.forEach((g, i) => { const e = d.edges[i]; let a = g.wall.p, q = g.wall.q; // 평행한 변은 다른 표시와 겹치지 않는 위치로 옮긴다
    const cand = []; for (const w of G.walls) for (let t = .12; t < .9; t += .06) for (const [m0, m1] of [[[w.x, w.y], [w.x + w.w, w.y]], [[w.x + w.w, w.y], [w.x + w.w, w.y + w.h]], [[w.x + w.w, w.y + w.h], [w.x, w.y + w.h]], [[w.x, w.y + w.h], [w.x, w.y]]]) { const z = [m0[0] + (m1[0] - m0[0]) * t, m0[1] + (m1[1] - m0[1]) * t], f = ptSeg(z, e.a, e.b); if (Math.abs(f.d - g.wall.d) > 15) continue; const A = V(z), B = V(f.q), bad = lab.b.reduce((x, r) => x + hitSeg(A, B, r), 0); const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], hz = Math.abs(A[0] - B[0]) > Math.abs(A[1] - B[1]), tw = hz ? 4.5 : 2, th = hz ? 2 : 4.5, lbl = lab.b.reduce((x, r) => x + (M[0] + tw > r[0] && M[0] - tw - (hz ? 0 : 2) < r[2] && M[1] + th > r[1] && M[1] - th - (hz ? 2 : 0) < r[3] ? 1 : 0), 0); cand.push({ z, f, bad: bad + lbl * 3 + Math.abs(t - .7) * .5 }); } // 숫자 자리도 비어 있어야 한다
    if (cand.length) { const c = cand.sort((x, y) => x.bad - y.bad)[0]; a = c.z; q = c.f.q; } const A = V(a), B = V(q); top += dimA(A, B, n0(g.wall.d), { size: 2.6, bold: true }); lab.seg(A, B, 1.6); });
  s += lab.draw(); const ty = AREA.y + AREA.h - 8, scale = '1:' + n, lx = AREA.x + AREA.w - LX, ink = (c, dash) => (x, y) => line(x, y, x + 9, y, { w: LW.main, dash, color: c });
  let L = text(lx, 20, '범례', { size: 3, bold: true, anchor: 'start' }) + line(lx, 22, lx + LX - 2, 22, { w: LW.thin }), ly = 28; const items = [[(x, y) => line(x, y, x + 9, y, { w: .6, dash: '3 .7 .6 .7 .6 .7' }), '대지 경계선'], [(x, y) => line(x, y, x + 9, y, { w: .6 }), '외벽 바깥면'], [(x, y) => line(x, y, x + 9, y, { w: LW.thin, dash: 'hidden' }), '처마 끝'], [ink(CS.sew), '오수관'], [(x, y) => circle(x + 4.5, y, 1.3, { w: LW.thin, color: CS.sew }), '오수받이'], [ink(CS.rain, 'dash'), '빗물관'], [(x, y) => rect(x + 3.2, y - 1.3, 2.6, 2.6, { w: LW.thin, color: CS.rain }), '빗물받이'], [ink(CS.wat, 'dot'), s0.water === '상수도' ? '수도 인입' : '지하수관'], [(x, y) => poly([[x + 4.5, y + 1.5], [x + 2.9, y - 1.5], [x + 6.1, y - 1.5]], { fill: '#000', w: LW.hair }), '출입구']]; for (const [f, t] of items) { L += f(lx + 1, ly) + text(lx + 13, ly, t, { size: 2.4, anchor: 'start', mid: true }); ly += 5.6; }
  const F = { N: '북', S: '남', E: '동', W: '서' }; ly += 6; L += text(lx, ly, '경계별 거리(mm)', { size: 3, bold: true, anchor: 'start' }); L += table(lx, ly + 3, [{ w: 16, label: '변', align: 'middle' }, { w: 22, label: '외벽', align: 'end' }, { w: 22, label: '처마 끝', align: 'end' }], gaps.map((g, i) => [`${i + 1} ${F[d.edges[i].face]}${d.edges[i].road ? '(도로)' : ''}`, n0(g.wall.d), n0(g.eave.d)]), { size: 2.2, row: 5.4 }).svg;
  s = s + top + L + viewTitle(AREA.x + aw / 2, ty, '배치도', scale) + scaleBar(AREA.x + 4, ty + 2, k) + northArrow(lx + LX - 14, ty - 12, 6.5, s0.north);
  const have = G.stalls.length + G.under.length, lack = have < G.cars, notes = ['거리는 외벽 바깥면에서 경계선까지 가장 가까운 값(mm). 처마 끝 거리는 표 참조.', '민법 제242조: 특별한 관습이 없으면 경계에서 0.5m 이상 띄운다. 지역 조례의 "대지 안의 공지"가 더 클 수 있어 건축과 확인(2026-12-30 확인).', /전용주거|일반주거/.test(s0.zone) ? '정북 일조(건축법 제61조): 높이 10m 이하는 정북쪽 경계에서 1.5m 이상. 2026-11-12부터 기준이 바뀌었으니 현행 조문과 조례 확인.' : '', `주차칸 ${lack ? `부족: ${G.cars}대 필요, ${have}대만 들어감` : '2.5×5.0m(주차장법 시행규칙, 일반형)'}${G.under.length ? `. 점선 P ${G.under.length}칸은 2층 밑 필로티` : ''}. 주차칸 아래에는 정화조를 두지 않는다.`, G.cars === 0 ? '연면적 50㎡ 이하라 주차 의무는 없지만 한 칸을 표시했다.' : '',
    /정화조|오수|개인/.test(s0.sewer) ? (G.septic ? '정화조 위치·크기는 표시용. 용량은 처리대상 인원으로 등록업체가 계산하고 설치신고·준공검사를 받는다.' : '정화조를 놓을 빈 자리를 못 찾았다. 집이나 주차 위치를 옮길 것.') : '오수는 공공하수관에 연결. 연결 위치와 깊이는 시·군 하수과 확인.', '빗물과 오수는 관을 따로 둔다. 빗물이 이웃 땅으로 흐르지 않게 한다.', G.well ? '지하수 관정은 정화조에서 최대한 멀리, 물이 흘러오는 위쪽에 둔다. 신고와 수질검사 필요.' : '', G.road ? '' : '접한 도로가 입력되지 않았다. 도로가 없으면 허가가 안 날 수 있다.', `대지 경사 ${s0.slopePct || 0}%(입력값). 방향과 높이는 현황측량으로 확인.`, '공사 전에 경계복원측량을 하고 말뚝 위치로 이 도면을 다시 맞춘다.'].filter(Boolean);
  return sheet({ id: 'site-plan', no: 'A-101', title: '배치도', scale, project: p, body: s, notes });
}
const hitSeg = (a, b, r) => { let n = 0; for (let i = 0; i <= 24; i++) { const x = a[0] + (b[0] - a[0]) * i / 24, y = a[1] + (b[1] - a[1]) * i / 24; if (x > r[0] - 1.5 && x < r[2] + 1.5 && y > r[1] - 1.5 && y < r[3] + 1.5 && i > 1) n++; } return n; };

/** rest=다른 분야 도면(목록표에 넣는다) */
export function sheets(p, d, rest = []) {
  if (!d.footprint.length) return [];
  const own = [cover(p, d), null, outline(p, d), ...unitSheets(p, d), ...measure(p, d), layout(p, d)];
  own[1] = index(p, [...own.map(s => s || { no: 'A-002', title: '도면 목록표', scale: '' }), ...rest]);
  return own;
}
