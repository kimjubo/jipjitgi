// 설비·전기 도면: E-101 전등 · E-102 전열 · E-103 약전/감지기 · E-104 분전반 회로표 · M-101 급수급탕 · M-102 오배수 · M-103 난방 · M-104 환기
// 배치는 sys/ 의 순수 계산이 하고, 여기서는 종이에 그리기만 한다. 근거·확인 상태는 각 도면 주기에 적는다(확인일 2026-12-30).
import { LW, AREA, line, rect, circle, poly, path, text, table, sheet, textW, viewTitle } from './frame.js';
import { fit, PLAN_BOX, underlay, outerDims, corner, Labels, roomNames, blockWalls, legend, noOf, nf, inner } from './sys/base.js';
import { elecModel, sum } from './sys/elec.js';
import { tagFloors, unitMark, panelGroups, meterSheet, perFloor } from './sys/units-mep.js';
import { supplyModel, drainModel, heatModel, ventModel, mainSize, LOOP_MAX, SP } from './sys/pipe.js';

const RED = '#b3261e', BLUE = '#1f5fa8', GREEN = '#1d7a4c', BROWN = '#7a4a1c', K = '#111';
const m1 = v => (v / 1000).toFixed(1);
const lab2 = v => Math.round(v * 100) / 100;

/* ---------- 기호 ---------- */
const SYM = {
  main: (x, y) => circle(x, y, 2.1, { w: LW.main, fill: '#fff' }) + line(x - 1.5, y - 1.5, x + 1.5, y + 1.5, { w: LW.thin }) + line(x - 1.5, y + 1.5, x + 1.5, y - 1.5, { w: LW.thin }),
  down: (x, y) => circle(x, y, 1.2, { w: LW.main, fill: '#fff' }) + circle(x, y, .35, { fill: K, stroke: 'none' }),
  wet: (x, y) => circle(x, y, 2, { w: LW.main, fill: '#fff' }) + circle(x, y, 1.2, { w: LW.thin }) + circle(x, y, .4, { fill: K, stroke: 'none' }),
  wall: (x, y) => circle(x, y, 1.4, { w: LW.main, fill: '#fff' }) + path(`M${x - 1.4} ${y}A1.4 1.4 0 0 0 ${x + 1.4} ${y}Z`, { fill: K, w: LW.thin }),
  sensor: (x, y) => circle(x, y, 2, { w: LW.main, fill: '#fff' }) + text(x, y, 'S', { size: 2.4, bold: true, mid: true }),
  em: (x, y) => rect(x - 2, y - 1.3, 4, 2.6, { w: LW.main, fill: '#dff0e4' }) + text(x, y, '비', { size: 1.9, bold: true, mid: true }),
  out: (x, y) => circle(x, y, 1.7, { w: LW.main, fill: '#fff' }) + poly([[x - 1.2, y - 1.2], [x + 1.2, y - 1.2], [x, y + 1.7]], { fill: K, w: LW.hair })
};
/** 벽에 붙는 기호: n=방 안쪽 방향, 벽면에서 조금 나온 원 */
const onWall = (t, s, r = 1.3) => [t.X(s.x) + s.n[0] * (r + .25), t.Y(s.y) + s.n[1] * (r + .25)];
const swSym = (x, y, n = [0, 1], w3) => circle(x, y, .95, { fill: w3 ? '#fff' : K, w: LW.main }) + line(x, y, x + n[0] * 2.6 + n[1] * 1.3, y + n[1] * 2.6 - n[0] * 1.3, { w: LW.main });
const outSym = (x, y, n = [0, 1], kind = 'g') => circle(x, y, 1.35, { w: LW.main, fill: kind === 'd' ? '#bbb' : '#fff' }) + line(x - .45 * n[1] - .55 * Math.abs(n[0]), y - .55 * Math.abs(n[1]) + .45 * n[0], x + .55 * Math.abs(n[0]) - .45 * n[1], y + .55 * Math.abs(n[1]) + .45 * n[0], { w: LW.main }) + line(x + .45 * n[1] - .55 * Math.abs(n[0]), y - .55 * Math.abs(n[1]) - .45 * n[0], x + .55 * Math.abs(n[0]) + .45 * n[1], y + .55 * Math.abs(n[1]) - .45 * n[0], { w: LW.main }) + (kind === 'w' ? path(`M${lab2(x - 2)} ${lab2(y + 1)}A2.1 2.1 0 1 1 ${lab2(x + 2)} ${lab2(y + 1)}`, { w: LW.thin }) : '');
const box = (x, y, s, o = {}) => rect(x - (o.w || 4.4) / 2, y - 1.6, o.w || 4.4, 3.2, { w: LW.main, fill: o.fill || '#fff' }) + text(x, y, s, { size: o.size || 2, bold: true, mid: true, fill: o.color });
const round = (x, y, s, o = {}) => circle(x, y, 1.9, { w: LW.main, fill: o.fill || '#fff' }) + text(x, y, s, { size: s.length > 1 ? 1.75 : 2.1, bold: true, mid: true });
/** 두 점을 잇는 휜 배선 */
const arc = (a, b, o = {}) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], k = o.bend ?? .16; return path(`M${a.map(lab2)}Q${lab2(mx - dy * k)} ${lab2(my + dx * k)} ${b.map(lab2)}`, { w: LW.thin, ...o }); };
const arcMid = (a, b, k = .16) => [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k / 2, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k / 2];
const pipe = (t, pts, o) => poly(pts.map(t.P), { close: false, w: LW.main, ...o });

/** 바닥 기구 그림(배관·전열 도면 공용) */
function fixSym(t, q, o = {}) {
  const c = o.color || '#777', X = t.X(q.x), Y = t.Y(q.y), hz = q.side === 'N' || q.side === 'S', w = t.L(hz ? q.w : q.h), h = t.L(hz ? q.h : q.w), P = { w: LW.thin, color: c };
  if (q.type === 'fd') return circle(X, Y, .9, { ...P, fill: '#fff' }) + line(X - .6, Y - .6, X + .6, Y + .6, P) + line(X - .6, Y + .6, X + .6, Y - .6, P);
  if (q.type === 'wc') { const n = q.n, bx = X - n[0] * w * .36, by = Y - n[1] * h * .36, tw = hz ? w : w * .28, th = hz ? h * .28 : h; return rect(bx - tw / 2, by - th / 2, tw, th, { ...P, fill: '#fff' }) + `<ellipse cx="${lab2(X + n[0] * w * .13)}" cy="${lab2(Y + n[1] * h * .13)}" rx="${lab2(hz ? w * .42 : w * .36)}" ry="${lab2(hz ? h * .36 : h * .42)}" fill="#fff" stroke="${c}" stroke-width="${LW.thin}"/>`; }
  if (q.type === 'shower') return rect(X - w / 2, Y - h / 2, w, h, { ...P, dash: 'dash' }) + line(X - w / 2, Y - h / 2, X + w / 2, Y + h / 2, { ...P, w: LW.hair }) + line(X - w / 2, Y + h / 2, X + w / 2, Y - h / 2, { ...P, w: LW.hair });
  const body = rect(X - w / 2, Y - h / 2, w, h, { ...P, fill: '#fff' });
  if (q.type === 'basin' || q.type === 'sink') return body + rect(X - w * .36, Y - h * .3, w * .72, h * .6, { ...P, rx: .8 });
  if (q.type === 'cook') return body + [-.22, .22].map(k => circle(X + (hz ? w * k : 0), Y + (hz ? 0 : h * k), Math.min(w, h) * .17, P)).join('');
  if (q.type === 'wash') return body + circle(X, Y, Math.min(w, h) * .34, P);
  return body;
}
const FIXNAME = { fridge: '냉', wash: '세', boiler: '보', cook: '인' };

/** 도면 공통 골격: 바탕 평면을 깔고 draw(t, lab) 이 준 그림을 얹는다 */
function planSheet({ project, floor, no, title, notes, legendItems, legendOpt = {}, extra = '', bbox, names = true, extraName, fixtures = [], fixNames, dims = true, planBox, draw }) {
  const b = floor.bbox, T = 250, t = fit(bbox || { x: b.x - T, y: b.y - T, w: b.w + 2 * T, h: b.h + 2 * T }, planBox || PLAN_BOX), lab = new Labels(); blockWalls(floor, t, lab);
  const outer = floor.rects.map(q => [t.X(q.x) - 2.6, t.Y(q.y) - 2.6, t.X(q.x + q.w) + 2.6, t.Y(q.y + q.h) + 2.6]), inn = r => { const q = inner(floor, r); return [t.X(q.x) - .5, t.Y(q.y) - .5, t.X(q.x + q.w) + .5, t.Y(q.y + q.h) + .5]; };
  let s = underlay(floor, t, { flatExt: true }) + (dims ? outerDims(floor, t) : ''); if (dims) { lab.block(t.X(b.x) - 16, t.Y(b.y) - 16, t.X(b.x + b.w) + 4, t.Y(b.y) - 8); lab.block(t.X(b.x) - 16, t.Y(b.y) - 16, t.X(b.x) - 8, t.Y(b.y + b.h) + 4); }
  fixtures.forEach(q => { s += fixSym(t, q); lab.block(t.X(q.x) - 1.6, t.Y(q.y) - 1.6, t.X(q.x) + 1.6, t.Y(q.y) + 1.6); if (fixNames && FIXNAME[q.type]) s += text(t.X(q.x), t.Y(q.y), FIXNAME[q.type], { size: 2, mid: true, fill: '#666' }); });
  s += draw(t, lab, { outer, inn }); if (names) roomNames(floor, t, lab, extraName); s += unitMark(floor, t, lab) + lab.draw();
  const by = AREA.y + 212; if (legendItems) s += legend(AREA.x + 3, by + 3, legendItems, { cols: 3, w: 62, ...legendOpt });
  s += extra + corner(t, project) + viewTitle(AREA.x + AREA.w / 2, AREA.y + 199, title, t.scale);
  return sheet({ id: no, no, title, scale: t.scale, project, body: s, notes });
}
const two = (d, f, name) => d.floors.filter(q => q.rooms.length).length > 1 ? `${f.name} ${name}` : name;
const ELEC = '전기공사는 전기공사업 등록업체가 시공하고 사용 전 점검·검사를 받는다. 이 도면은 견적·협의용 초안. 회로·차단기·전선 굵기는 전기공사업자가 부하와 시공 방법으로 다시 계산해 확정.';

/* ---------- E-101 전등 ---------- */
function eLight(project, d, m) {
  const f = m.floor;
  return planSheet({ project, floor: f, no: noOf('E-101', f), title: two(d, f, '전등·스위치 평면도'), fixtures: m.fixtures,
    extraName: r => { const w = sum(m.lights.filter(l => l.room === r && !l.outdoor), l => l.W); return w ? `${w}W` : null; },
    legendItems: [[SYM.main, '천장등(LED 방등)'], [SYM.down, '매입등(다운라이트)'], [SYM.wet, '방습등(욕실·다용도실)'], [SYM.wall, '벽등·간접등(거울·싱크)'], [SYM.sensor, '센서등(현관)'], [SYM.out, '외등(방우형)'], ...(m.parts ? [[SYM.em, '비상등(정전 때 켜짐)']] : []), [(x, y) => swSym(x, y), '스위치 h=1,200 (숫자=구수)'], [(x, y) => swSym(x, y, [0, 1], true), '3로 스위치(위·아래층 양쪽)'], [(x, y) => arc([x - 3, y], [x + 3, y], { dash: 'hidden' }), '스위치 배선(천장·벽 속)'], [(x, y) => text(x, y, 'C1', { size: 2.2, mid: true, bold: true, fill: RED }), '회로 번호(E-104 회로표)']],
    notes: ['스위치 중심 높이는 바닥 마감면에서 1,200. 문 손잡이 쪽 벽, 문틀에서 약 150~200 떨어뜨림(기준값).', '욕실 스위치는 물이 튀지 않게 문 밖에 둔다. 욕실 스위치 1구는 환풍기.', '욕실·다용도실·외부 등은 방습·방우형(IPX4 이상 권장, 제품 표시 확인).', '등 W는 LED 기준 방 넓이 × 5~8W/㎡ 어림값. 밝기는 조명 가게에 방 크기를 말하고 lm으로 확정.', '전등 회로는 공용부와 침실·욕실로 나눔. 한 회로가 떨어져도 집 전체가 어두워지지 않게.', '계단은 위·아래에서 모두 끄고 켜는 3로 스위치.', ...(m.parts ? ['회로 번호는 집·가게·공용마다 C1부터 따로 센다. 공용 등은 공용 분전반에서 먹인다.', '비상등·유도등 자리와 개수는 소방설비업체가 확정.'] : []), '매입등 구멍으로 단열·기밀층이 뚫리지 않게 기밀형 박스 또는 단열재 아래 설비층 사용.', ELEC],
    draw: (t, lab, G) => { let s = '';
      for (const l of m.lights) { const p = [t.X(l.x), t.Y(l.y)]; if (l.sw) { const q = onWall(t, l.sw, 1), k = p[0] > q[0] ? .13 : -.13; s += arc(q, p, { dash: 'hidden', bend: k, color: '#555' }); const mid = arcMid(q, p, k); lab.seg(q, mid, .2); lab.seg(mid, p, .2); } }
      for (const l of m.lights) { const x = t.X(l.x), y = t.Y(l.y); s += SYM[l.kind](x, y); lab.dot(x, y, 2.1); }
      const seen = new Set(); for (const l of m.lights) { const k = l.room.id + (l.outdoor ? 'o' : ''); if (seen.has(k) || !l.c) continue; seen.add(k); lab.add(t.X(l.x), t.Y(l.y), l.c.no, { size: 2.1, bold: true, fill: RED, pri: 8, ...(l.outdoor ? { out: G.outer } : { within: G.inn(l.room) }) }); }
      for (const w of m.switches) { const [x, y] = onWall(t, w, 1); s += swSym(x, y, w.n, w.way3); lab.dot(x, y, 1.6); lab.dot(x + w.n[0] * 2 + w.n[1] * .8, y + w.n[1] * 2 - w.n[0] * .8, .9); lab.add(x, y, w.way3 ? '3로' : `${w.gangs}구` + (w.of !== w.room ? ` ${w.of.name}` : ''), { size: 1.9, pri: 7, r: 1.6, within: G.inn(w.room) }); }
      return s; } });
}

/* ---------- E-102 전열 ---------- */
function eOutlet(project, d, m) {
  const f = m.floor, cs = [...new Set(m.outlets.map(o => o.c))].filter(Boolean).sort((a, b) => a.no.slice(1) - b.no.slice(1));
  return planSheet({ project, floor: f, no: noOf('E-102', f), title: two(d, f, '콘센트·분전반 평면도'), fixtures: m.fixtures, fixNames: true,
    legendItems: [[(x, y) => outSym(x, y), '콘센트 2구 접지형 h=300'], [(x, y) => outSym(x, y, [0, 1], 'w'), '방우형(덮개) 콘센트'], [(x, y) => outSym(x, y, [0, 1], 'd'), '전용 1구(에어컨·인덕션)'], [(x, y) => box(x, y, 'L', { fill: '#222', color: '#fff' }), '분전반 h=1,500~1,800'], [(x, y) => arc([x - 3, y], [x + 3, y]), '회로 배선(벽·바닥 속 CD관)'], [(x, y) => text(x, y, 'C5', { size: 2.2, mid: true, bold: true, fill: RED }), '회로 번호(E-104 회로표)'], [(x, y) => text(x, y, 'H1100', { size: 1.9, mid: true }), '바닥 마감면에서 중심 높이'], [(x, y) => text(x, y, '냉·세', { size: 1.9, mid: true }), '냉장고·세탁기 / 보=보일러, 인=인덕션']],
    notes: ['일반 콘센트 높이 300(중심). 조리대 1,100, 욕실 1,200, 에어컨 2,100(기준값, 가구·기기 위치에 맞춰 조정).', '모든 콘센트는 접지극 있는 것. 욕실·다용도실·외부는 방우형 덮개.', '욕실 콘센트는 정격감도전류 15mA 이하, 0.03초 이하 누전차단기로 보호하는 기준이 알려져 있음(해설 자료로만 확인. 현행 한국전기설비규정(KEC) 조문은 확인 필요). 샤워기에서 가장 먼 자리에.', '인덕션·에어컨·세탁건조·식기세척기·냉장고는 전용 회로. 멀티탭 금지.', '외벽 콘센트 박스 둘레는 기밀 테이프로 막는다. 안 막으면 결로가 생김.', '분전반 앞은 문이 90° 넘게 열리게 비워 둔다. 욕실·신발장 안쪽 금지.', '선 하나는 전선 묶음 경로의 뜻. 실제 배선은 현장에서 가장 짧은 길로.', ELEC],
    draw: (t, lab, G) => { let s = ''; const at = o => onWall(t, o, 1.35);
      for (const c of cs) { // 같은 방 안은 가까운 순으로 잇는다
        const rooms = [...new Set(m.outlets.filter(o => o.c === c).map(o => o.room))]; for (const r of rooms) { const os = m.outlets.filter(o => o.c === c && o.room === r && !o.outdoor); if (os.length < 2) continue; const rest = os.slice(1); let cur = os[0]; while (rest.length) { rest.sort((a, b) => Math.hypot(a.x - cur.x, a.y - cur.y) - Math.hypot(b.x - cur.x, b.y - cur.y)); const n = rest.shift(), a = at(cur), b = at(n), cx = t.X(r.x + r.w / 2), cy = t.Y(r.y + r.h / 2), side = (b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0]) > 0 ? .13 : -.13; s += arc(a, b, { bend: side, color: '#555' }); const mid = arcMid(a, b, side); lab.seg(a, mid, .2); lab.seg(mid, b, .2); cur = n; } } }
      for (const o of m.outlets) { const [x, y] = at(o); s += outSym(x, y, o.n, o.kind); lab.dot(x, y, 1.7); }
      for (const o of m.outlets) { const [x, y] = at(o); lab.add(x, y, [o.c?.no || '', ...(o.name || o.h !== 300 ? [`${o.name || ''}${o.h !== 300 ? ' H' + o.h : ''}`.trim()] : [])], { size: 1.9, r: 1.5, pri: o.name ? 9 : 7, fill: RED, bg: true, lead: true, ...(o.outdoor ? { out: G.outer } : { within: G.inn(o.room) }) }); }
      for (const p of m.panels || (m.panel ? [m.panel] : [])) { const x = t.X(p.x) + p.n[0] * 1.9, y = t.Y(p.y) + p.n[1] * 1.9; s += box(x, y, 'L', { fill: '#222', color: '#fff' }); lab.dot(x, y, 2.4); lab.add(x, y, p.unit ? p.unit.name + ' 분전반' : '분전반', { size: 2.2, bold: true, pri: 10, r: 2.4 }); }
      return s; } });
}

/* ---------- E-103 약전·감지기 ---------- */
const WEAK = { TV: 'TV', LAN: 'LAN', WP: '월패드', AP: '무선AP', T: '온도조절기', DP: '현관 카메라', S: '연기', H: '열', CO: '일산화탄소', EX: '소화기' };
const wSym = (k, x, y) => k === 'S' ? round(x, y, 'S') : k === 'H' ? round(x, y, 'H') : k === 'CO' ? round(x, y, 'CO', { fill: '#e4e4e0' }) : k === 'AP' ? round(x, y, 'AP') : k === 'EX' ? poly([[x, y - 2], [x + 2, y + 1.6], [x - 2, y + 1.6]], { fill: '#222', w: LW.thin }) + text(x, y + .5, '소', { size: 1.8, fill: '#fff', mid: true, bold: true }) : box(x, y, { TV: 'TV', LAN: 'LAN', WP: 'WP', T: 'T', DP: 'DP' }[k], { w: k === 'T' ? 3 : 4.6, size: 1.9 });
function eWeak(project, d, m) {
  const f = m.floor, it = (k, l) => [(x, y) => wSym(k, x, y), l], gas = m.weak.some(w => w.kind === 'CO');
  return planSheet({ project, floor: f, no: noOf('E-103', f), title: two(d, f, '약전·감지기 평면도'), fixtures: m.fixtures,
    legendItems: [it('S', '단독경보형 감지기(연기식) 천장'), it('H', '감지기(열식 권장: 주방·다용도실)'), ...(gas ? [it('CO', '일산화탄소 경보기')] : []), it('EX', '소화기(2단위 이상)'), it('TV', 'TV 단자 h=300'), it('LAN', '인터넷 단자 CAT.6 h=300'), it('WP', '월패드(인터폰) h=1,400'), it('DP', '현관 카메라·초인종 h=1,400'), it('T', '난방 온도조절기 h=1,400'), it('AP', '무선 공유기(천장)'), [(x, y) => box(x, y, 'TC', { fill: '#ddd' }), '통신단자함 h=300~500'], [(x, y) => line(x - 3, y, x + 3, y, { w: LW.thin, dash: 'center', color: BLUE }), '통신 배선(단자함에서 각각)']],
    notes: [...(m.parts ? ['여러 집·가게 건물은 층수·면적에 따라 자동화재탐지설비·유도등·스프링클러가 붙을 수 있다. 아래 단독경보형은 최소 배치이고 소방설비업체·소방서 협의로 확정.'] : []), '주택 소유자는 소화기와 단독경보형 감지기를 설치해야 함(소방시설법 제10조, 시행령 제10조. 2026-12-30 확인).', '감지기는 구획된 실(침실·거실·주방 등 벽으로 나뉜 공간)마다 1개 이상. 소화기는 층마다 능력단위 2단위 이상 1개, 걸어서 20m 이내. 세부는 시·도 조례라 지역 확인 필요.', '주방은 요리 연기로 잘못 울리기 쉬워 열식 권장. 조례가 연기식을 요구하면 따른다.', '감지기는 벽·보에서 600, 에어컨·환기구에서 1,500 떨어뜨림(기준값, 제품 설명서 확인).', ...(gas ? ['가스보일러를 새로 놓으면 일산화탄소 경보기 설치 의무(2020년 정부 안내로 확인. 옥외 설치 예외·현행 기준은 가스안전공사 확인).'] : []), '통신단자함 안에 공유기용 2구 콘센트를 넣고, 방마다 빈 관(CD 16) 1개를 더 묻어 둔다.', '약전선은 전력선과 관·박스를 따로 쓴다. 나란히 가면 300 이상 띄움(기준값).', '욕실 온도조절기는 욕실 밖 스위치 옆.', '정보통신공사는 등록업체 확인.'],
    draw: (t, lab, G) => { let s = ''; const pos = w => w.ceil ? [t.X(w.x), t.Y(w.y)] : [t.X(w.x) + (w.n?.[0] || 0) * 2.4, t.Y(w.y) + (w.n?.[1] || 0) * 1.9];
      const TC = (m.parts || [m]).filter(q => q.tel).map(q => ({ q, tc: [t.X(q.tel.x) + q.tel.n[0] * 2, t.Y(q.tel.y) + q.tel.n[1] * 2] }));
      for (const { q, tc } of TC) for (const w of q.weak.filter(w => ['TV', 'LAN', 'WP', 'DP', 'AP'].includes(w.kind))) { const p = pos(w), k = p[0] > tc[0] ? .08 : -.08; s += arc(tc, p, { dash: 'center', color: BLUE, bend: k, w: LW.hair * 1.3 }); }
      for (const w of m.weak) { const p = pos(w); s += wSym(w.kind, ...p); lab.dot(...p, 2.4); if (['WP', 'DP', 'CO', 'EX'].includes(w.kind)) lab.add(...p, WEAK[w.kind], { size: 1.9, r: 2.4, pri: 6, bg: true, ...(w.outdoor ? { out: G.outer } : { within: G.inn(w.room) }) }); if (w.kind === 'T' && w.of !== w.room) lab.add(...p, w.of.name, { size: 1.9, r: 2, pri: 6, bg: true, within: G.inn(w.room) }); }
      for (const { tc } of TC) { s += box(...tc, 'TC', { fill: '#ddd' }); lab.dot(...tc, 2.4); lab.add(...tc, '통신단자함', { size: 2.1, r: 2.4, pri: 9, bold: true, bg: true }); }
      return s; } });
}

/* ---------- E-104 분전반 ---------- */
const unitList = n => n.length > 3 ? `${n[0]} 외 ${n.length - 1}곳` : n.join('·');
function ePanel(project, d, E, G, i = 0) {
  const { circuits: cs, load } = E, n = cs.length, X = AREA.x + 4, Y = AREA.y + 16; let s = viewTitle(AREA.x + 62, AREA.y + 6, G ? `${unitList(G.names)} 분전반` : '분전반 단선 결선도');
  const step = Math.min(13, 224 / n), bx = X + 52, y0 = Y + 14; // 세로 모선에서 가로로 갈라지는 결선도
  s += rect(X + 22, Y + 1, 102, step * n + 22, { w: LW.thin, dash: 'dash' }) + text(X + 24, Y + 5.2, '분전반(접지 단자대 포함)', { size: 2.3, anchor: 'start', bold: true });
  const my = y0 + (n - 1) * step / 2; s += circle(X + 7, my, 4, { w: LW.main }) + text(X + 7, my, 'Wh', { size: 3, bold: true, mid: true }) + text(X + 7, my + 7.4, '전력량계', { size: 2.1 }) + text(X + 7, my + 10.4, '(한전)', { size: 2 }) + line(X + 11, my, X + 32, my, { w: LW.main }) + text(X + 16.5, my - 1.6, load.feeder, { size: 1.9 });
  s += rect(X + 32, my - 4, 12, 8, { w: LW.main, fill: '#fff' }) + text(X + 38, my - 1.2, '주차단기', { size: 1.9, mid: true }) + text(X + 38, my + 1.6, `${load.main}A`, { size: 2.4, bold: true, mid: true }) + line(X + 44, my, bx, my, { w: LW.main }) + line(bx, y0, bx, y0 + (n - 1) * step, { w: .8 });
  cs.forEach((c, i) => { const y = y0 + i * step, sp = c.kind === 'spare'; s += line(bx, y, bx + 12, y, { w: LW.main }) + rect(bx + 12, y - 2.1, 15, 4.2, { w: LW.main, fill: c.sens === '15mA' ? '#ddd' : '#fff' }) + text(bx + 19.5, y, sp ? '예비' : `${c.br} ${c.sens}`, { size: 1.85, mid: true }) + line(bx + 27, y, bx + 40, y, { w: LW.thin, dash: sp ? 'hidden' : undefined }) + text(bx + 41.5, y, c.no, { size: 2.3, bold: true, anchor: 'start', mid: true, fill: RED }) + text(bx + 48, y, sp ? '-' : `${nf(c.va)}VA`, { size: 2, anchor: 'start', mid: true }); });
  const tx = AREA.x + 134, tb = table(tx, AREA.y + 10, [{ w: 11, label: '회로', align: 'middle' }, { w: 52, label: '용도' }, { w: 15, label: '개수', align: 'middle' }, { w: 18, label: '부하(VA)', align: 'end' }, { w: 14, label: '전류(A)', align: 'end' }, { w: 27, label: '누전차단기 2P', align: 'middle' }, { w: 47, label: '전선(CD관 속)' }],
    cs.map(c => [c.no, c.use, c.cnt, c.va ? nf(c.va) : '-', c.va ? (c.va / 220).toFixed(1) : '-', c.kind === 'spare' ? c.br === '-' ? '자리만' : c.br : `${c.br} / ${c.sens}`, c.wire]).concat([['', '합계(설비용량)', '', nf(load.total), '', '', '']]), { size: 2.2, row: Math.min(6.4, 190 / (n + 2)) });
  s += viewTitle(tx + 92, AREA.y + 6, '회로 부하표') + tb.svg;
  const y2 = AREA.y + 10 + tb.h + 7, r2 = table(tx, y2, [{ w: 62, label: '부하 계산' }, { w: 38, label: '값', align: 'end' }, { w: 84, label: '계산' }], [['설비용량 합계', nf(load.total) + ' VA', '회로 부하를 전부 더함'], ['최대수요(동시에 쓰는 양)', nf(load.demand) + ' VA', '3,000VA까지 100% + 나머지 40% (수용률 기준값, 확인 필요)'], ['최대 전류', load.amp.toFixed(1) + ' A', '최대수요 ÷ 220V'], ['주차단기', load.main + ' A', '최대 전류 × 1.25 바로 위 규격'], ['한전 계약전력 협의값', load.kw + ' kW', '전기공사업자가 한전에 신청. 5kW가 넘으면 비용 문의']], { size: 2.2 });
  s += r2.svg;
  const no = i ? `E-104-${i + 1}` : 'E-104';
  return sheet({ id: no, no, title: G && G.names.length < 3 ? `${G.names.join('·')} 분전반` : '분전반 결선도·회로표', project, body: s, notes: [...(G ? [`${G.names.join(', ')} 공통. 회로 번호는 이 분전반 안에서만 센다.`] : []), '단상 220V 기준. 모든 회로에 누전차단기(전기가 새면 0.03초 안에 끊는 차단기).', '부하값은 어림값(기준값). 실제 제품 명판의 소비전력으로 바꿔 다시 계산.', '차단기 정격 ≤ 전선 허용전류여야 함. 전선이 단열재 속을 지나면 열이 안 빠져 허용전류가 줄어드니 굵기를 다시 본다.', '인덕션은 제품에 따라 3~7kW. 30A를 넘으면 전선·차단기를 한 단계 올린다.', '욕실 회로 15mA 기준은 해설 자료로만 확인. 현행 KEC 조문은 전기공사업자 확인 필요.', '예비 회로 2개 이상. 태양광·전기차 충전기를 생각하면 분전반 자리를 더 크게.', '낙뢰·과전압 보호장치(SPD)와 접지 저항은 전기공사업자가 결정.', ELEC] });
}

/* ---------- M-101 급수·급탕 ---------- */
function mSupply(project, d, S, x) {
  const f = x.floor, multi = S.floors.length > 1, n = S.floors.reduce((a, q) => a + q.runs.length, 0), cap = 9, cols = [{ w: 9, label: 'No', align: 'middle' }, { w: 33, label: '기구' }, { w: 13, label: '급수', align: 'middle' }, { w: 13, label: '급탕', align: 'middle' }, { w: 16, label: '길이(m)', align: 'end' }];
  const rows = x.runs.filter(r => r.no).map(r => [String(r.no), `${r.unit ? r.unit.name + ' ' : ''}${r.q.room.name} ${r.q.name}`.replace(/\(.*\)/, ''), '15A', r.hot ? '15A' : '-', m1(r.lenC)]), tw = 84, half = Math.ceil(rows.length / 2) > cap ? rows.length : Math.ceil(rows.length / 2);
  const many = x.runs.some(r => r.unit), nc = Math.ceil(rows.length / 13), per = Math.ceil(rows.length / nc), slim = [7, 32, 9, 9, 12].map((w, i) => ({ ...cols[i], w, label: cols[i].label.replace('길이(m)', 'm') })), ty = AREA.y + 215, tabs = many && rows.length > 9 ? Array.from({ length: nc }, (_, i) => table(AREA.x + 70 + i * (nc > 2 ? 71 : tw + 3), ty, nc > 2 ? slim : cols, rows.slice(i * per, (i + 1) * per), { size: 2, row: 4 }).svg).join('') : [rows.slice(0, half), rows.slice(half)].filter(r => r.length).map((r, i) => table(AREA.x + 70 + i * (tw + 3), ty, cols, r, { size: 2, row: Math.min(5, 46 / (r.length + 1)) }).svg).join('');
  const it = (o, l) => [(a, b) => line(a - 4, b, a + 4, b, o), l], wet = 'M-101';
  return planSheet({ project, floor: f, no: noOf(wet, f), title: two(d, f, '급수·급탕 배관 평면도'), fixtures: x.list,
    legendItems: [it({ w: LW.main, color: BLUE }, '급수(찬물) 단독관 묶음'), it({ w: LW.main, color: RED, dash: 'dash' }, '급탕(더운물) 단독관 묶음'), [(a, b) => box(a, b, 'WD', { fill: '#dbe7f5' }), '급수·급탕 분배기 + 밸브'], [(a, b) => circle(a, b, .9, { fill: '#fff', w: LW.main }), '기구 연결(숫자=표 번호)'], ...(f.index ? [[(a, b) => circle(a, b, 1.6, { w: LW.main }) + line(a - 1, b + 1, a + 1, b - 1, { w: LW.thin }), '입상관(아래층에서 올라옴)']] : [[(a, b) => poly([[a - 2, b - 1.4], [a + 2, b], [a - 2, b + 1.4]], { fill: BLUE, stroke: 'none' }), `인입 ${mainSize(n)}`]])], legendOpt: { cols: 1, w: 62 }, extra: tabs,
    notes: ['분배기에서 기구마다 이음매 없는 관 한 가닥(PB 또는 PE-X 15A). 벽·바닥 속에 이음매가 없어 새는 곳이 줄어듦.', '선은 여러 가닥을 한 줄로 묶어 그린 것. 길이표가 가닥별 길이(수평+입상+여유 5%).', `물 들어오는 관은 ${mainSize(n)}(기준값). ${/지하수|관정/.test(project.site.water || '') ? '지하수는 펌프·압력탱크 뒤에 연결하고 수질검사 필요.' : '계량기 뒤 감압밸브를 달고 수압은 수도사업소에 확인.'}`, '외부 매설관은 지역 동결심도보다 깊게(기준값은 관할 지자체 확인). 외벽 단열재 바깥으로 물관이 지나지 않게.', '더운물·찬물 관은 100 이상 띄우고 둘 다 보온재(급탕은 10~20t 이상).', '벽을 닫기 전에 수압시험. 압력·시간은 관 제조사 기준에 맞추고 사진을 남긴다.', '양변기·세면기·싱크마다 앵글밸브(개별 잠금).', '상수도 인입은 지자체 지정 급수공사업체가 시공.'],
    draw: (t, lab, G) => { let s = ''; const off = .75; // 급수·급탕 두 선을 종이에서 나란히
      const seg = new Map(), add = (pts, h) => pts.slice(1).forEach((p, i) => { const q = pts[i]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1) return; const k = (h ? 'h' : 'c') + [...q, ...p].map(Math.round); seg.set(k, [q, p, h]); });
      x.runs.forEach(r => { add(r.pts, false); if (r.hot) add(r.pts, true); });
      for (const [q, p, h] of seg.values()) { const a = t.P(q), b = t.P(p), hz = Math.abs(a[1] - b[1]) < Math.abs(a[0] - b[0]), o = h ? off : -off, A = hz ? [a[0], a[1] + o] : [a[0] + o, a[1]], B = hz ? [b[0], b[1] + o] : [b[0] + o, b[1]]; s += line(...A, ...B, { w: LW.main, color: h ? RED : BLUE, dash: h ? 'dash' : undefined }); lab.seg(A, B, .5); }
      for (const r of x.runs) { const [X, Y] = t.P([r.q.x, r.q.y]); if (!r.no) { s += circle(X, Y, 1.7, { w: LW.main, fill: '#fff' }) + line(X - 1.1, Y + 1.1, X + 1.1, Y - 1.1, { w: LW.thin }); lab.dot(X, Y, 2); lab.add(X, Y, r.q.name, { size: 2.1, bold: true, r: 2, pri: 9, bg: true }); continue; } s += circle(X, Y, 1, { fill: '#fff', w: LW.main }); lab.dot(X, Y, 1.4); lab.add(X, Y, `${r.no} ${r.q.name.replace(/\(.*\)/, '')}`, { size: 2, r: 1.6, pri: 8, bg: true }); }
      for (const q of x.parts || [x]) { const sub = q.unit ? !q.own : f.index, [sx, sy] = t.P([q.src.x, q.src.y]); s += sub ? circle(sx, sy, 1.9, { w: LW.main, fill: '#fff' }) + line(sx - 1.2, sy + 1.2, sx + 1.2, sy - 1.2, { w: LW.thin }) : box(sx, sy, 'WD', { fill: '#dbe7f5' }); lab.dot(sx, sy, 2.4); lab.add(sx, sy, (q.unit ? q.unit.name + ' ' : '') + (sub ? '입상관' : '분배기'), { size: 2.2, bold: true, r: 2.6, pri: 10, bg: true }); }
      if (!f.index) { const [sx, sy] = t.P([x.src.x, x.src.y]), w = f.walls.filter(w => w.ext).map(w => ({ w, d: Math.abs((w.dir === 'h' ? x.src.y : x.src.x) - w.at) + ((w.dir === 'h' ? x.src.x : x.src.y) > w.a && (w.dir === 'h' ? x.src.x : x.src.y) < w.b ? 0 : 1e6) })).sort((a, b) => a.d - b.d)[0]?.w;
        if (w) { const o = { N: -1, W: -1, S: 1, E: 1 }[w.face], hz = w.dir === 'h', e = hz ? [sx + 5, t.Y(w.at) + o * 5.5] : [t.X(w.at) + o * 5.5, sy + 4], g = hz ? [sx + 5, sy] : [sx, sy + 4]; s += line(...e, ...g, { w: LW.cut, color: BLUE }) + line(...g, sx, sy, { w: LW.cut, color: BLUE }) + poly(hz ? [[e[0] - 1.3, e[1]], [e[0] + 1.3, e[1]], [e[0], e[1] - o * 3]] : [[e[0], e[1] - 1.3], [e[0], e[1] + 1.3], [e[0] - o * 3, e[1]]], { fill: BLUE, stroke: 'none' }); lab.seg(e, g, .8); lab.add(...e, `인입 ${mainSize(n)}`, { size: 2, pri: 10, r: 1.6, fill: BLUE, bg: true, out: G.outer }); } }
      return s; } });
}

/* ---------- M-102 오배수 ---------- */
function mDrain(project, d, D) {
  return D.fx.map(({ floor: f, list }) => { const gs = D.groups.filter(g => g.floor === f), first = f === D.fx[0].floor; if (!gs.length && !first) return null;
    const b = first && D.b ? D.b : f.bbox, near = 1900, far = 1700, tank = D.septic ? 3100 : 900, bb = { x: b.x - 300, y: b.y - 300, w: b.w + 600, h: b.h + 600 };
    if (first) { const ext = s => { if (s === 'N') { bb.y -= near; bb.h += near; } if (s === 'S') bb.h += near; if (s === 'W') { bb.x -= near; bb.w += near; } if (s === 'E') bb.w += near; }; ext(D.side); if (D.pits.length) { const L = far + tank; if (D.h) { if (!D.toHi) bb.x -= L; bb.w += L; } else { if (!D.toHi) bb.y -= L; bb.h += L; } } }
    const rows = D.pits.filter(p => p.from).map(p => [`${p.from.no} → ${p.no}`, '100A', m1(p.len), '1/100', nf(p.drop), `GL-${nf(p.from.inv)}`, `GL-${nf(p.inv)}`]);
    const tb = first && rows.length ? table(AREA.x + 74, AREA.y + 215, [{ w: 34, label: '외부 본관' }, { w: 12, label: '관경', align: 'middle' }, { w: 15, label: '길이(m)', align: 'end' }, { w: 14, label: '구배', align: 'middle' }, { w: 16, label: '낙차(mm)', align: 'end' }, { w: 19, label: '시작 관저', align: 'end' }, { w: 19, label: '끝 관저', align: 'end' }], rows, { size: 2, row: Math.min(5, 46 / (rows.length + 1)) }).svg : '';
    const it = (o, l) => [(x, y) => line(x - 4, y, x + 4, y, o), l], P = { stroke: '#fff', w: 1 };
    return planSheet({ project, floor: f, no: noOf('M-102', f), title: two(d, f, '오배수·통기 배관 평면도'), fixtures: list.filter(q => q.drain), bbox: bb, dims: false,
      legendItems: [it({ w: .6, color: BROWN }, '오수관 100A(양변기 포함)'), it({ w: LW.main, color: GREEN }, '배수관 50·75A(물만)'), it({ w: LW.main, dash: 'hidden', color: '#555' }, '통기관 50A(지붕 위까지)'), [(x, y) => rect(x - 1.8, y - 1.8, 3.6, 3.6, { w: LW.main, fill: '#fff' }) + line(x - 1.8, y - 1.8, x + 1.8, y + 1.8, { w: LW.hair }), '오수받이(점검 뚜껑)'], [(x, y) => circle(x, y, 1.5, { w: LW.main, fill: '#fff' }) + text(x, y, 'V', { size: 2, mid: true, bold: true }), '통기관 올라가는 자리'], [(x, y) => circle(x, y, 1, { w: LW.thin }) + line(x - .6, y - .6, x + .6, y + .6, { w: LW.thin }), '바닥배수(냄새막이 트랩)']], legendOpt: { cols: 1, w: 66 }, extra: tb,
      notes: ['구배(물이 흐르는 기울기): 65A 이하 1/50, 75A·100A 1/100 이상. 1m 갈 때 각각 20mm, 10mm 내려감. 국내 설계기준(KDS) 원문은 확인 못한 관용 기준값.', '관저 = 관 안쪽 바닥 높이, GL = 집 둘레 땅 높이. 끝 관저가 하수관·정화조 입구보다 높아야 흘러감. 땅을 파기 전에 레벨기로 확인.', '기초 콘크리트를 치기 전에 관을 묻고 물채움 시험. 친 뒤에는 고칠 수 없음.', '방향이 바뀌는 곳은 45° 이음 두 개. 90° 직각으로 꺾지 않는다.', '통기관은 지붕 위 또는 외벽 밖으로 빼고 창에서 멀리(기준값: 창 위 600 이상 또는 옆 3m 이상).', D.septic ? '하수처리구역 밖은 개인하수처리시설(정화조·오수처리시설) 설치신고 대상. 용량은 인원·면적으로 산정하고, 설계·시공은 등록업체가 맡음. 자리는 배치도 A-101이 기준이고, 이 도면은 관이 나가는 쪽만 보여 준다.' : '공공하수도에 잇는 배수설비는 관할 하수도 관청에 신고(하수도법). 분류식 지역은 빗물관과 반드시 따로.', '빗물은 이 관에 섞지 않는다. 처마홈통·빗물받이는 따로 배수로로.', '땅에 묻는 관은 언 땅 깊이와 차 무게를 견디게 덮는다. 차가 지나면 보호 콘크리트.'],
      draw: (t, lab) => { let s = ''; const V = [];
        for (const g of gs) { const c = g.main.soil ? BROWN : GREEN, up = g.up, e = up ? g.stack : g.end, A = t.P(g.start), B = t.P(e);
          for (const q of g.branches) { const a = t.P(q.pts[0]), z = t.P(q.pts[1]); if (Math.hypot(a[0] - z[0], a[1] - z[1]) > .5) { s += line(...a, ...z, { w: LW.main, color: GREEN }); lab.seg(a, z, .5); } s += circle(...a, .7, { fill: GREEN, stroke: 'none' }); lab.add(...a, `${q.f.name} ${q.dia}A`, { size: 1.9, r: 1.6, pri: 7, bg: true }); }
          s += line(...A, ...B, { w: g.main.soil ? .6 : LW.main, color: c }); lab.seg(A, B, .6); const M = t.P([g.main.x, g.main.y]); s += circle(...M, .9, { fill: c, stroke: 'none' }); lab.add(...M, `${g.main.name} ${g.main.soil ? 100 : g.main.drain}A`, { size: 1.9, r: 1.6, pri: 7, bg: true });
          if (!up) { const y = [(B[0] * 2 + A[0]) / 3, (B[1] * 2 + A[1]) / 3]; lab.add(...y, `${g.dia}A ${g.dia >= 75 ? '1/100' : '1/50'}`, { size: 2, r: 1.2, pri: 9, fill: c, bg: true, bold: true }); }
          const v = g.stack; if (up) { s += circle(...t.P(v), 2, { w: LW.main, fill: '#fff' }) + text(...t.P(v), '↓', { size: 2.6, mid: true, bold: true }); lab.dot(...t.P(v), 2.2); lab.add(...t.P(v), `입상관 ${g.dia}A 아래층으로`, { size: 2, pri: 9, r: 2.2, bg: true, fill: c }); } else V.push([v, g]); }
        for (const [v, g] of V) { const p = t.P(v), q = D.h ? [p[0] + 4, p[1]] : [p[0], p[1] + 4]; s += line(...p, ...q, { w: LW.main, dash: 'hidden', color: '#555' }) + circle(...q, 1.4, { w: LW.main, fill: '#fff' }) + text(...q, 'V', { size: 1.9, bold: true, mid: true }); lab.dot(...q, 1.7); }
        if (first && D.pits.length) { const pp = D.pits.map(p => t.P(p.xy)); s += poly(pp, { close: false, w: .7, color: BROWN }); pp.slice(1).forEach((p, i) => lab.seg(pp[i], p, .7));
          for (const g of D.groups.filter(g => g.up && !g.over)) { const p = t.P(g.stack), e = t.P(g.end); s += circle(...p, 1.7, { w: LW.main, fill: '#fff' }) + circle(...p, .7, { fill: BROWN, stroke: 'none' }); lab.dot(...p, 2); s += line(...p, ...e, { w: .6, color: BROWN, dash: 'dash' }); lab.seg(p, e, .6); lab.add(...p, g.tops ? `${g.floor.name}~${g.tops[g.tops.length - 1]} ${g.dia}A 입상` : `위층 ${g.dia}A 입상`, { size: 1.9, pri: 8, r: 1.6, bg: true }); }
          D.pits.forEach((p, i) => { const [x, y] = pp[i]; s += rect(x - 1.9, y - 1.9, 3.8, 3.8, { w: LW.main, fill: '#fff' }) + line(x - 1.9, y - 1.9, x + 1.9, y + 1.9, { w: LW.hair }); lab.dot(x, y, 2.3); lab.add(x, y, [p.no, `관저 GL-${nf(p.inv)}`], { size: 2, r: 2.4, pri: 10, bg: true }); });
          const e = pp[pp.length - 1], sg = D.toHi ? 1 : -1, L = t.L(2600), W = t.L(1500), z = D.h ? [e[0] + sg * 7, e[1]] : [e[0], e[1] + sg * 7]; s += line(...e, ...z, { w: .7, color: BROWN });
          if (D.septic) { const r = D.h ? [sg > 0 ? z[0] : z[0] - L, z[1] - W / 2, L, W] : [z[0] - W / 2, sg > 0 ? z[1] : z[1] - L, W, L]; s += rect(...r, { w: LW.cut, fill: '#f1efe9' }) + (D.h ? line(r[0] + L * .6, r[1], r[0] + L * .6, r[1] + W, { w: LW.thin }) : line(r[0], r[1] + L * .6, r[0] + W, r[1] + L * .6, { w: LW.thin })); lab.block(r[0], r[1], r[0] + r[2], r[1] + r[3]); lab.add(r[0] + r[2] / 2, r[1] + r[3] / 2, ['정화조·오수처리시설', '(실제 자리는 A-101)'], { size: 2.1, pri: 12, r: Math.max(2, (D.h ? W : L) / 2 + .8), bold: true, bg: true, rings: [0, 1.5, 3] }); }
          else { s += poly(D.h ? [[z[0] + sg * 3, z[1]], [z[0], z[1] - 1.5], [z[0], z[1] + 1.5]] : [[z[0], z[1] + sg * 3], [z[0] - 1.5, z[1]], [z[0] + 1.5, z[1]]], { fill: BROWN, stroke: 'none' }); lab.add(...z, '공공하수관으로', { size: 2.2, pri: 12, r: 3, bold: true, bg: true }); } }
        return s; } }); }).filter(Boolean);
}

/* ---------- M-103 난방 ---------- */
function mHeat(project, d, H) {
  if (H[0]?.unit) H = perFloor(d, H).map(({ floor, parts }) => ({ floor, parts, list: parts.flatMap(x => x.list), loops: parts.flatMap(x => x.loops.map(l => ({ ...l, unit: x.unit }))), manifold: parts[0].manifold }));
  return H.map(x => { const f = x.floor, tot = sum(x.loops, l => l.len), n = x.loops.length, cols = [{ w: 10, label: '회로', align: 'middle' }, { w: 27, label: x.parts ? '호수·방' : '방' }, { w: 14, label: '면적(㎡)', align: 'end' }, { w: 16, label: '코일(m)', align: 'end' }, { w: 16, label: '왕복(m)', align: 'end' }, { w: 16, label: '합계(m)', align: 'end' }];
    const rows = x.loops.map(l => [l.no, (l.unit ? l.unit.name + ' ' : '') + l.room.name + (l.part ? ` ${l.part}구역` : ''), l.area.toFixed(1), m1(l.coilLen), m1(l.leadLen * 2), m1(l.len)]).concat([['', '합계', sum(x.loops, l => l.area).toFixed(1), m1(sum(x.loops, l => l.coilLen)), m1(sum(x.loops, l => l.leadLen * 2)), m1(tot)]]), two2 = rows.length > 9, per = two2 ? Math.ceil(rows.length / 2) : rows.length, tb = [rows.slice(0, per), rows.slice(per)].filter(r => r.length).map((r, i) => table(AREA.x + 58 + i * 102, AREA.y + 215, cols, r, { size: 2, row: Math.min(5, 48 / (r.length + 1)) }).svg).join('');
    const over = x.loops.filter(l => l.len > LOOP_MAX);
    return planSheet({ project, floor: f, no: noOf('M-103', f), title: two(d, f, '난방 배관 평면도'), fixtures: x.list.filter(q => ['sink', 'boiler', 'wash', 'fridge'].includes(q.type)), fixNames: true, extra: tb,
      legendItems: [[(a, b) => line(a - 4, b, a + 4, b, { w: LW.thin, color: RED }), `난방관 PE-X 15A @${SP}`], [(a, b) => line(a - 4, b, a + 4, b, { w: LW.main, color: BLUE, dash: 'dash' }), '분배기 연결관(왕복)'], [(a, b) => box(a, b, 'HM', { fill: '#f6dcd9' }), x.parts ? '온수분배기(집마다 하나)' : `온수분배기 ${n}구`], [(a, b) => circle(a, b, 1.9, { fill: '#fff', w: LW.thin }) + text(a, b, 'H1', { size: 1.8, bold: true, mid: true }), '회로 번호']], legendOpt: { cols: 1, w: 50 },
      notes: [`관 간격 ${SP}(기준값). 추운 지역·큰 창 앞은 150으로 좁힌다.`, '한 회로 80m 이하로 나눔(기준값. 분배기·관 제조사 기준 확인). 길이가 비슷해야 방마다 고르게 따뜻함.', '벽에서 200 띄우고, 싱크·냉장고·세탁기 밑은 뺀다(기준값).', '아래에서부터: 콘크리트 → 단열재 → 기포콘크리트 또는 축열층 → 난방관 → 시멘트 모르타르 40~50 → 마감. 단열재는 방열관과 바탕층 사이에 설치(건축물의 설비기준 등에 관한 규칙 별표 1의7, 2026-12-30 원문 확인).', '방열관은 이음매 없이 한 가닥. 문 아래 지나는 곳은 보호관.', '모르타르 치기 전에 수압시험을 하고 압력을 건 채로 바닥을 친다. 분배기마다 방 이름표.', /전기|히트/.test(project.house.finishes.heating || '') ? '난방 방식에 맞춰 열원 연결을 다시 확인.' : '보일러 연결과 가스 배관은 가스시설시공업 등록업체가 시공. 배기통·일산화탄소 경보기 확인.', ...(over.length ? [`${over.map(l => l.no).join(', ')} 회로가 80m를 넘음. 분배기를 옮기거나 더 나눌 것.`] : []), ...(x.parts ? ['집마다 보일러·분배기가 따로. 회로 번호도 집마다 H1부터 센다. 가게와 공용 계단·복도에는 난방관을 깔지 않는다(가게는 냉난방기).'] : []), '현관·계단·창고·보일러실은 난방 제외(바꿔도 됨).'],
      draw: (t, lab) => { let s = ''; const used = {};
        for (const l of x.loops) { s += poly(l.pts.map(t.P), { close: false, w: LW.thin, color: RED }); }
        x.loops.forEach((l, i0) => { const own = x.parts ? x.loops.filter(q => q.unit === l.unit) : x.loops, i = x.parts ? own.indexOf(l) : i0, o = (i - (own.length - 1) / 2) * .7, P = l.lead.map(p => t.P(p).map(v => v + o)), e = t.P(l.lead[l.lead.length - 1]); P.push([P[P.length - 1][0], e[1]], e); // 회로마다 조금씩 비켜 그린다
          s += poly(P, { close: false, w: .7, color: '#fff' }) + poly(P, { close: false, w: LW.main * .8, color: BLUE, dash: 'dash' }); });
        for (const l of x.loops) { const c = l.pts, xs = c.map(p => p[0]), ys = c.map(p => p[1]), a = t.X((Math.min(...xs) + Math.max(...xs)) / 2), b = t.Y((Math.min(...ys) + Math.max(...ys)) / 2), k = l.room.id; used[k] = (used[k] || 0) + 1; const str = `${l.no} ${l.room.name}`, w = Math.max(textW(str, 2.2), textW(m1(l.len) + 'm', 2.1)) + 2; s += rect(a - w / 2, b - 3.2, w, 6.4, { fill: '#fff', w: LW.thin }) + text(a, b - .4, str, { size: 2.2, bold: true }) + text(a, b + 2.5, m1(l.len) + 'm', { size: 2.1 }); lab.block(a - w / 2, b - 3.2, a + w / 2, b + 3.2); }
        for (const q of x.parts || [x]) { const p = t.P([q.manifold.x, q.manifold.y]); s += box(p[0], p[1], 'HM', { fill: '#f6dcd9', w: 6 }); lab.dot(...p, 3); lab.add(...p, (q.unit ? q.unit.name + ' ' : '') + `온수분배기 ${q.loops.length}구`, { size: 2.2, bold: true, pri: 10, r: 3, bg: true }); }
        for (const r of f.rooms) if (!x.loops.some(l => l.room === r) && r.type !== 'void') lab.add(t.X(r.x + r.w / 2), t.Y(r.y + r.h / 2), [r.name, '난방 없음'], { size: 2.1, center: true, pri: 4, bg: true });
        return s; }, names: false }); });
}

/* ---------- M-104 환기 ---------- */
const dif = (a, b, k) => rect(a - 1.8, b - 1.8, 3.6, 3.6, { w: LW.main, fill: k ? '#dcebfa' : '#f3e3d5' }) + (k ? line(a - 1.8, b - 1.8, a + 1.8, b + 1.8, { w: LW.thin }) + line(a - 1.8, b + 1.8, a + 1.8, b - 1.8, { w: LW.thin }) : line(a - 1.8, b + 1.8, a + 1.8, b - 1.8, { w: LW.thin }));
const fan = (a, b) => circle(a, b, 2.1, { w: LW.main, fill: '#fff' }) + text(a, b, 'F', { size: 2.3, mid: true, bold: true });
function mVent(project, d, V) {
  return V.floors.map(x => { const f = x.floor, multi = V.floors.length > 1, rows = [...x.S.map(a => ['급기', a]), ...x.R.map(a => ['환기', a])].map(([k, a]) => [k, (a.unit ? a.unit.name + ' ' : '') + a.r.name, a.vol.toFixed(1), String(a.q), a.q > 60 ? '100A × 2' : '100A']);
    const per = Math.ceil(rows.length / 2) > 9 ? rows.length : Math.ceil(rows.length / 2), cols = [{ w: 11, label: '구분', align: 'middle' }, { w: 25, label: '방' }, { w: 16, label: '부피(㎥)', align: 'end' }, { w: 17, label: '풍량(㎥/h)', align: 'end' }, { w: 16, label: '덕트', align: 'middle' }];
    const tb = [rows.slice(0, per), rows.slice(per)].filter(r => r.length).map((r, i) => table(AREA.x + 66 + i * 88, AREA.y + 215, cols, r, { size: 2, row: 5 }).svg).join('');
    const it = (o, l) => [(a, b) => line(a - 4, b, a + 4, b, o), l];
    return planSheet({ project, floor: f, no: noOf('M-104', f), title: two(d, f, '환기 평면도'), fixtures: x.list.filter(q => ['wc', 'cook', 'shower', 'basin'].includes(q.type)), extra: tb,
      legendItems: [it({ w: .5, color: BLUE }, '급기 덕트(깨끗한 바깥공기)'), it({ w: .5, color: BROWN, dash: 'dash' }, '환기 덕트(쓴 공기)'), [(a, b) => dif(a, b, 1), '급기구(천장)'], [(a, b) => dif(a, b, 0), '환기구(천장)'], [(a, b) => fan(a, b), '배기팬(욕실·후드)'], [(a, b) => box(a, b, 'ERV', { fill: '#e4efe7', w: 6 }), '전열교환 환기장치']], legendOpt: { cols: 1, w: 60, row: 5.4 },
      notes: [...(V.units ? ['집·가게마다 환기장치를 따로 둔다. 옆집과 덕트를 잇지 않는다. 표는 층 전체, 아래 부피는 건물 합계.'] : []), `필요 환기량 = 집 안 부피 ${V.V.toFixed(0)}㎥ × 0.5회/h ≈ ${V.Q}㎥/h. 두 시간에 한 번 집 공기를 통째로 바꾸는 양.`, '시간당 0.5회는 신축 공동주택 등에 적용하는 기준(건축물의 설비기준 등에 관한 규칙 제11조). 단독주택은 의무가 아니고 허가권자가 설치를 권장할 수 있다(같은 조 제4항).' + (V.units ? ' 이 건물이 의무 대상인지는 건축사 확인.' : ''), '침실·거실로 넣고 복도·주방·드레스룸에서 뺀다. 방문 아래 틈 10~15(기준값)로 공기가 지나감.', '바깥 흡입구와 배출구는 1,500 이상 띄우고, 보일러 배기통·정화조 통기에서 멀리(기준값, 제품 기준 확인).', '욕실팬 80㎥/h 이상, 레인지후드 300㎥/h 이상(기준값). 각각 바깥으로 바로 빼고 역류방지 댐퍼 설치.', '바깥으로 나가는 덕트는 바깥쪽으로 1/100 내리고 단열. 안 하면 물이 맺혀 천장이 젖음.', '덕트는 짧고 곧게. 주름관은 끝부분 1m 이내.', '필터 갈 점검구 450×450.', ...(multi ? [`위·아래층 합계 ${V.supQ}㎥/h. 층마다 장치를 두거나 한 대로 잇는 방법을 업체와 비교.`] : [])],
      draw: (t, lab, G) => { let s = ''; for (const q of x.parts || [x]) s += one(q, t, lab, G); return s; } }); });
  function one(x, t, lab, G) { let s = ''; const multi = V.floors.length > 1, u = t.P([x.unit.x, x.unit.y]);
        const duct = (sp, col, dash, o) => { if (!sp) return; const seen = new Set(); sp.runs.forEach(r => r.pts.slice(1).forEach((p, i) => { const q = r.pts[i], k = [...q, ...p].map(Math.round).join(); if (seen.has(k) || Math.hypot(p[0] - q[0], p[1] - q[1]) < 1) return; seen.add(k); const a = t.P(q).map(v => v + o), b = t.P(p).map(v => v + o); s += line(...a, ...b, { w: .5, color: col, dash }); lab.seg(a, b, .6); })); };
        duct(x.sup, BLUE, undefined, -.8); duct(x.ret, BROWN, 'dash', .8);
        for (const [sp, k] of [[x.sup, 1], [x.ret, 0]]) sp?.runs.forEach(r => { const p = t.P([r.target.x, r.target.y]); s += dif(...p, k); lab.dot(...p, 2.3); lab.add(...p, `${r.target.q}㎥/h`, { size: 2, r: 2.3, pri: 8, bg: true, fill: k ? BLUE : BROWN }); });
        for (const g of x.fans) { const a = t.P([g.x, g.y]), o = t.P(g.out.xy), hz = 'NS'.includes(g.out.face), c = hz ? [a[0], o[1]] : [o[0], a[1]], e = c; s += line(...a, ...e, { w: .5, color: '#555' }) + cap(e, g.out.face); lab.seg(a, e, .6); s += fan(...a); lab.dot(...a, 2.4); lab.add(...a, [g.name, `${g.dia}A ${g.q}㎥/h`], { size: 1.9, r: 2.4, pri: 7, bg: true }); }
        // 장치 → 바깥 흡입·배출
        const hz = 'NS'.includes(x.ew.face), oo = t.P(x.ew.xy); for (const [k, nm, col] of [[-1, '흡입', BLUE], [1, '배출', BROWN]]) { const v = x.vents[k < 0 ? 0 : 1], a = hz ? [t.X(v), u[1]] : [u[0], t.Y(v)], e = hz ? [a[0], oo[1]] : [oo[0], a[1]]; s += poly([u, a, e], { close: false, w: .5, color: col, dash: k > 0 ? 'dash' : undefined }) + cap(e, x.ew.face, col); lab.seg(a, e, .6); const of = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[x.ew.face]; lab.block(e[0] - 1.5, e[1] - 1.5, e[0] + 1.5 + of[0], e[1] + 1.5 + of[1]); lab.add(e[0] + of[0] * 1.5, e[1] + of[1] * 1.5, nm, { size: 2, pri: 9, r: 2, fill: col, bg: true, out: G.outer }); }
        s += box(...u, 'ERV', { fill: '#e4efe7', w: 8 }); lab.block(u[0] - 4, u[1] - 2, u[0] + 4, u[1] + 2); lab.add(...u, `환기장치 ${multi ? x.q : V.Q}㎥/h 이상`, { size: 2.1, bold: true, pri: 11, r: 3.2, bg: true });
        return s; }
}
const cap = (p, face, color = '#555') => { const v = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[face], q = [-v[1], v[0]]; return poly([[p[0] + q[0] * 1.5, p[1] + q[1] * 1.5], [p[0] - q[0] * 1.5, p[1] - q[1] * 1.5], [p[0] + v[0] * 2.2, p[1] + v[1] * 2.2]], { fill: color, stroke: 'none' }); };

export function sheets(project, d) {
  if (!d.floors.some(f => f.rooms.length)) return [];
  tagFloors(d); const E = elecModel(project, d), S = supplyModel(project, d), D = drainModel(project, d);
  return [...E.floors.flatMap(m => [eLight(project, d, m), eOutlet(project, d, m), eWeak(project, d, m)]), ...(E.units ? [...panelGroups(E).map((g, i) => ePanel(project, d, g.E, g, i)), meterSheet(project, E, ELEC)] : [ePanel(project, d, E)]),
    ...S.floors.map(x => mSupply(project, d, S, x)), ...(D?.groups.length ? mDrain(project, d, D) : []), ...mHeat(project, d, heatModel(project, d)), ...mVent(project, d, ventModel(project, d))];
}
/** 다른 화면(물량·체크리스트)이 쓸 수 있는 계산값 */
export const mepModel = (project, d) => ({ elec: elecModel(project, d), supply: supplyModel(project, d), drain: drainModel(project, d), heat: heatModel(project, d), vent: ventModel(project, d) });
