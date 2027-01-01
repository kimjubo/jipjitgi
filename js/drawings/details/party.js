// D-111 세대 경계벽, D-112 층간 바닥. 여러 집·가게 건물에만 붙는다. 치수는 대표 시공값.
import * as F from '../frame.js';
import { view, sysOf, isFrame, nf, drawStack, floorStack, stackT, title, keyBox, REF, hatchOf } from './common.js';
import { bld } from '../units.js';
const { LW, AREA } = F;
/** 경계벽 층 [이름, 두께, 열전도율] */
const LAY = { 목구조: [['방화 석고보드 2겹', 25, .25], ['2x4 스터드+글라스울', 89, .045], ['공기층', 25, 0], ['2x4 스터드+글라스울', 89, .045], ['방화 석고보드 2겹', 25, .25]], 경량철골: [['방화 석고보드 2겹', 25, .25], ['경량철골 스터드+글라스울', 89, .05], ['공기층', 25, 0], ['경량철골 스터드+글라스울', 89, .05], ['방화 석고보드 2겹', 25, .25]], 조적: [['시멘트 모르타르', 18, 1.4], ['시멘트벽돌 1.0B', 190, .6], ['시멘트 모르타르', 18, 1.4]], 철근콘크리트: [['석고보드+마감', 12.5, .25], ['철근콘크리트', 200, 2.3], ['석고보드+마감', 12.5, .25]] };
const lay = p => LAY[sysOf(p)] || LAY.철근콘크리트;
/** 벽 종류표용. 모양은 common.wallU 와 같다 */
export function partyU(p) { let x = 0; const rows = lay(p).map(([name, t, lam]) => { const o = { name, t, lam, x0: x, x1: x + t, struct: /스터드|콘크리트|벽돌/.test(name), h: hatchOf(name), R: lam ? t / 1000 / lam : .086 }; x += t; return o; }), R = .22 + rows.reduce((a, r) => a + r.R, 0); return { rows, Rsi: .11, Rso: .11, R, U: 1 / R }; }
const thick = p => lay(p).reduce((a, l) => a + l[1], 0);

export function partyWall(p, d) {
  const B = bld(p, d); if (!B.on || !d.floors.some(f => f.walls.some(w => !w.ext && B.of.get(w.rooms[0]) !== B.of.get(w.rooms[1])))) return null;
  const L = partyU(p).rows, T = thick(p), fr = isFrame(sysOf(p)), n = 10, v = view(AREA.x + 92, AREA.y + 150, n), top = 700; let s = '';
  const slab = fr ? 235 : 210, slabs = z => fr ? v.box(-620, z, T + 1240, slab, { w: LW.thin }) + v.box(-620, z + slab - 18, T + 1240, 18, { h: 'wood', w: LW.main }) : v.box(-620, z, T + 1240, slab, { h: 'concrete', w: LW.cut });
  s += slabs(-slab) + slabs(top); for (const l of L) s += v.box(l.x0, 0, l.t, top, { h: l.h, w: l.struct ? LW.cut : LW.thin }); if (fr) s += v.box(L[1].x0, top, T - 50, slab - 18, { h: 'insul', w: LW.main });
  for (const [a, b] of [[-620, -12], [T + 12, T + 620]]) { let z = 0; for (const [t, h] of [[fr ? 18 : 70, fr ? 'wood' : 'insul'], [50, null]]) { s += v.box(a, z, b - a, t, { h, w: LW.thin }); z += t; } s += v.box(a < 0 ? -12 : T, 0, 12, z, { w: LW.thin, h: 'insul' }) + v.box(a, top - 60, b - a, 12.5, { w: LW.main }); }
  s += v.brk(-620, -slab - 30, -620, top + slab + 30) + v.brk(T + 620, -slab - 30, T + 620, top + slab + 30) + v.dh(0, T, top + slab + 110, nf(T)) + v.tx(-380, 400, '이쪽 집', { size: 3, bold: true, mid: true }) + v.tx(T + 380, 400, '옆집·가게·계단실', { size: 3, bold: true, mid: true });
  s += v.labels(v.X(T + 620) + 8, [...L.slice(0, Math.ceil(L.length / 2) + (L.length > 3 ? 1 : 0)).map((l, i) => [l.x0 + l.t / 2, 560 - i * 70, `${l.name} ${nf(l.t)}`]), [T / 2, top + 4, fr ? '벽은 위층 바닥판 밑까지. 장선 사이도 글라스울+석고보드로 막음' : '벽은 위층 슬래브 밑까지 빈틈없이 타설'], [T + 6, 100, '측면 완충재 10. 바닥 소리가 벽으로 안 넘어가게'], [T + 300, top - 55, '천장판은 경계벽에서 끊는다. 천장 속 통로 없음']], { w: 70, top: AREA.y + 20, bottom: AREA.y + 190 });
  s += title(v.X(T / 2), AREA.y + 192, '세대 경계벽 수직 단면', n);
  const q = view(AREA.x + 222, AREA.y + 200, 20), W = 1500; for (const l of L) s += q.box(0, l.x0, W, l.t, { h: l.h, w: l.struct ? LW.cut : LW.thin }); s += q.box(350, 0, 90, 50, { fill: '#333' }) + q.box(1050, T - 50, 90, 50, { fill: '#333' }) + q.dh(395, 1095, -90, '600 이상 엇갈림', { from: 0 }) + title(q.X(W / 2), AREA.y + 217, '콘센트 자리(평면)', 20);
  s += keyBox(AREA.x + 4, AREA.y + 212, 190, '하자 막는 핵심', ['경계벽을 뚫는 관·전선 둘레는 내화 채움재로 막고 시험성적서를 챙긴다', '콘센트 상자를 벽 양쪽 같은 자리에 두면 말소리가 샌다. 600 이상 비켜 둔다', '욕실 배관은 경계벽 속에 넣지 않는다. 물 내리는 소리가 옆집에 그대로 들린다', ...(fr ? ['두 줄 스터드는 서로 닿지 않게 세운다. 못 하나로 이어져도 소리가 건넌다'] : ['콘크리트 곰보(빈 곳)는 메운 뒤 마감한다'])], 2.5);
  return F.sheet({ id: 'D-111', no: 'D-111', title: '세대 경계벽 상세', scale: '1:10', project: p, body: s, notes: [`이 건물 경계벽 두께 ${nf(T)}(마감 포함 대표값).`, '집과 집, 집과 가게, 집과 계단실 사이 벽은 불을 견디는 내화구조이면서 소리를 막는 구조로 한다. 인정 두께·재료는 건축물의 피난·방화구조 등의 기준에 관한 규칙에서 건축사가 확인.', ...(fr ? ['뼈대 벽은 내화구조·차음구조로 인정받은 구성(시험성적서)을 그대로 따라야 한다. 이 그림은 구성 예시.'] : []), '평면도의 벽은 칸막이 두께로 그려져 있다. 실제 경계벽은 더 두꺼우니 안쪽 치수를 다시 잰다.', '계단실 쪽 현관문은 저절로 닫히는 방화문(창호표).', REF] });
}

export function unitFloor(p, d) {
  const B = bld(p, d); if (!B.on || d.floors.length < 2) return null; const sys = sysOf(p), fr = isFrame(sys), fin = p.house.finishes.floor, pil = B.piloti.area > 1, n = 5; let s = '';
  const sec = (x, y, st, under, ttl, w = 520) => { const v = view(x, y, n), r = drawStack(v, st, 0, w, 0, { first: 90 }), b = r.bottom; let g = r.svg, z = 0; const pos = [0]; st.forEach(l => { z -= l.t; pos.push(z); }); const X = st.map((l, i) => [w - 60 - i * 24, r.mid[i], `${l.n} ${nf(l.t)}`]); let e = b;
    for (const [t, h, nm, gap] of under) { if (!gap) g += v.box(0, e - t, w, t, { h, w: /슬래브/.test(nm) ? LW.cut : LW.thin }); e -= t; pos.push(e); X.push([w - 120, e + t / 2, nm]); }
    return g + v.brk(0, 20, 0, e - 20) + v.brk(w, 20, w, e - 20) + F.dimChain('v', pos.map(q => v.Y(q)), v.X(-60), pos.slice(1).map((q, i) => nf(pos[i] - q)), { size: 2 }) + v.labels(v.X(w) + 6, X, { w: 48, top: y - 8, bottom: v.Y(e) + 14 }) + title(v.X(w / 2), v.Y(e) + 12, ttl, n); };
  const ceil = [[120, null, '천장 속 빈 곳(배관·전선)', true], [12.5, null, '석고보드+천장지']], body = fr ? [[235, 'insul', '장선 사이 글라스울 140 이상']] : [[210, 'concrete', '철근콘크리트 슬래브 210']], st = floorStack(sys, false, fin, p.site.climate), home = B.sum.homes.length;
  s += sec(AREA.x + 24, AREA.y + 24, home ? st : [{ n: '포세린 타일+모르타르', t: 60 }], [...body, ...ceil], home ? '위아래 집 사이 바닥' : '위아래 가게 사이 바닥');
  if (pil) s += sec(AREA.x + 24, AREA.y + 142, st, [[210, 'concrete', '철근콘크리트 슬래브(보·기둥은 S-104)'], [180, 'insul', '준불연 단열재(두께는 에너지 계산값 확인)'], [30, null, '금속 천장재(불연), 지진에 안 떨어지게 매닮']], '필로티 위 2층 바닥');
  const shop = B.sum.shops.length && home;
  s += keyBox(AREA.x + 196, AREA.y + 18, 122, '하자 막는 핵심', ['완충재는 이음매를 테이프로 붙이고 벽을 따라 10mm 띠를 세운다. 모르타르가 벽에 닿으면 발소리가 그대로 전해진다', '완충재 위 비닐이 찢어지면 모르타르가 새서 소리 다리가 생긴다. 붓기 전에 찢어진 곳을 메운다', '기포콘크리트와 모르타르는 두께 자를 꽂고 붓는다', '욕실 배수관은 아래층 천장 속에서 차음재로 감싼다', ...(shop ? ['가게 위층 집은 음식 냄새·소리가 올라온다. 배기 덕트는 공용 샤프트로 지붕까지 올린다', '가게 천장의 배관 구멍은 모두 내화 채움재로 막는다'] : []), ...(pil ? ['필로티 천장 단열이 끊기면 2층 방바닥이 차고 결로가 생긴다. 보 옆면까지 감싼다', '필로티 천장 속 수도관은 얼기 쉽다. 단열재 안쪽(따뜻한 쪽)으로 지난다'] : [])], 2.6);
  s += F.table(AREA.x + 196, AREA.y + 150, [{ w: 62, label: '자리' }, { w: 30, label: '바닥 전체(mm)', align: 'end' }, { w: 30, label: '난방관', align: 'middle' }], [...(home ? [['위아래 집 사이', nf(stackT(st) + (fr ? 235 : 210)), '있음']] : []), ...(pil ? [['필로티 위 2층', nf(stackT(st) + 420), '있음']] : []), ...(B.sum.shops.length ? [['가게 바닥', '슬래브+타일', '없음']] : []), ...(B.units.some(u => u.kind === 'common') ? [['공용 계단·복도', '슬래브+석재', '없음']] : [])], { size: 2.4 }).svg;
  return F.sheet({ id: 'D-112', no: 'D-112', title: '층간 바닥 상세', scale: '1:5', project: p, body: s, notes: ['층간소음 기준(바닥 두께·성능시험)은 공동주택과 다가구가 다르다. 이 건물에 맞는 값은 건축사 확인.', '콘크리트 벽식 구조의 공동주택은 슬래브 210 이상과 바닥충격음 성능을 함께 보는 것이 일반적이다.', '위아래 집 사이 바닥은 내화구조여야 한다. 뚫는 관마다 내화 채움.', ...(fr ? [`${sys} 바닥은 콘크리트보다 발소리가 잘 울린다. 차음석고·이중천장·완충재를 더하는 안을 업체와 정한다.`] : []), ...(pil ? ['필로티 천장은 바깥 공기에 닿는 바닥으로 보고 단열한다. 두께는 에너지 화면 값을 따른다.'] : []), REF] });
}
