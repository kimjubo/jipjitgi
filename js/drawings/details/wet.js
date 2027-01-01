// 상세 4: 욕실 방수·타일(D-106), 온돌 바닥(D-107)
import * as F from '../frame.js';
import { bld, coldRoom } from '../units.js';
import { heatModel } from '../sys/pipe.js';
import { joist, pitchOf } from '../sys/struct-calc.js';
import { ROOM_TYPES } from '../../core/model.js';
import { view, layers, sysOf, isFrame, floorStack, stackT, drawStack, title, keyBox, nf, REF } from './common.js';
const { LW, AREA } = F, B = AREA.y + AREA.h;

export function bath(p, d) {
  const baths = d.floors.flatMap(f => f.rooms.filter(r => r.type === 'bath').map(r => ({ r, f }))); if (!baths.length) return null;
  const sys = sysOf(p), fr = isFrame(sys), up = fr && baths.some(b => b.f.index > 0), st = floorStack(sys, true, p.house.finishes.floor, p.site.climate), I = layers(sys, false), wt = I.reduce((a, l) => a + l.t, 0), S = I.find(l => l.struct); let s = '';
  const n = 5, v = view(AREA.x + 40, AREA.y + 98, n), hz = 420, SL = -stackT(st), W = 900, dz = -20; // 0 = 복도 마감면
  let g = ''; const x0 = I[0].x0;
  I.forEach(l => { g += v.box(l.x0 - I[I.length - 1].x1, SL, l.t, hz - SL, { h: l.h, w: l.struct ? LW.cut : LW.thin }); }); // 벽 안쪽 면=0
  // 바닥: 슬래브, 단열, 방통, 방수, 몰탈, 타일
  g += v.box(-wt, SL - 120, W + 330, 120, { h: 'concrete', w: LW.cut });
  const q1 = dz, q2 = dz - 22, fl = (x, a) => a - Math.min(1, x / 420) * 8 - (x > 420 ? 0 : 0) + (x > 520 ? (x - 520) / (W - 520) * 8 : 0);
  g += v.box(12, SL, W - 12, 40, { h: 'insul', w: LW.thin }) + v.pg([[12, SL + 40], [W, SL + 40], [W, fl(W, q2)], [520, fl(520, q2)], [420, fl(420, q2)], [12, fl(12, q2)]], { w: LW.thin });
  for (const x of [90, 220, 350, 600, 730, 850]) g += v.dot(x, SL + 54, 10, { fill: '#fff', w: LW.main });
  const wp = [[4, hz], [4, fl(12, q2) + 14], [18, fl(12, q2) + 2], [420, fl(420, q2) + 2], [440, fl(420, q2) - 14]], wq = [[500, fl(520, q2) - 14], [520, fl(520, q2) + 2], [W - 2, fl(W, q2) + 2], [W - 2, -6], [W + 58, -6]];
  g += v.ln(wp, { w: 1.1 }) + v.ln(wq, { w: 1.1 });
  for (let x = 14; x < W - 20;) { const w = x < 420 ? 98 : 98; if (x + w > 420 && x < 520) { x = 524; continue; } const e = Math.min(x + w, x < 420 ? 420 : W - 6); g += v.pg([[x, fl(x, q1) - 9], [e, fl(e, q1) - 9], [e, fl(e, q1)], [x, fl(x, q1)]], { w: LW.main, h: null, fill: '#e4e4e0' }); x = e + 3; }
  for (let z = -10; z < hz; z += 303) g += v.box(8, z, 9, Math.min(300, hz - z), { w: LW.main, fill: '#e4e4e0' });
  // 배수구와 트랩
  g += v.box(425, SL - 200, 90, fl(420, q1) - SL + 200, { fill: '#fff', w: LW.main }) + v.box(415, fl(420, q1) - 12, 110, 8, { fill: '#888', w: LW.thin }) + v.ln([[437, fl(420, q1) - 14], [437, SL - 60], [503, SL - 60], [503, fl(420, q1) - 14]], { w: LW.main }) + v.box(452, SL - 40, 36, 120, { w: LW.main }) + v.box(438, SL - 59, 64, 40, { fill: '#ddd', stroke: 'none', w: 0 });
  // 문턱
  g += v.box(W, SL, 60, -SL - 8, { w: LW.main, h: 'concrete' }) + v.box(W - 12, -6, 84, 22, { fill: '#e4e4e0', w: LW.cut }) + v.box(W + 5, 16, 50, hz - 16, { w: LW.main, h: 'wood' });
  const hall = drawStack(v, st, W + 60, W + 211, 0, { first: 80 }); g += hall.svg;
  g += v.brk(-wt - 15, hz, 20, hz) + v.brk(W, hz, W + 60, hz) + v.dv(dz, 0, W - 60, '20 이상', { bg: true }) + F.text(v.X(150), v.Y(60), '물매 1/50~1/100 →', { size: 2.4 }) + F.text(v.X(700), v.Y(60), '← 물매', { size: 2.4 }) + v.tx(W / 2, 200, '욕실', { size: 3 }) + v.tx(W + 140, 100, '복도', { size: 3 });
  const col = v.X(W + 211) + 5; g += v.labels(col, [[13, 380, '벽 타일(떠붙임 금지, 전면 접착)'], [4, 330, '도막방수 2회 이상'], [-10, 280, fr ? '시멘트보드 12.5 또는 방수 석고보드 2겹' : '미장 바탕'], [-60, 240, S.name], [W + 30, 200, '방수 문틀. 아래는 실란트'], [W + 40, 8, '문턱. 방수층이 문턱 밑까지 넘어간다'], [hall.mid.length ? W + 160 : 0, hall.mid[0], '복도 마감']], { w: 335 - col - 5, top: AREA.y + 6, bottom: AREA.y + 92, size: 2.2 });
  s += g;
  const by = v.Y(SL - 120) + 7; s += [[250, fl(250, q1) - 4, '바닥 타일(미끄럼 방지)'], [330, fl(330, q2) + 2, '방수층'], [160, SL + 60, '물매 모르타르+온수관'], [470, SL - 40, '봉수 50 이상 트랩(냄새 막는 물고임)'], [620, SL + 20, 'XPS 단열'], [760, SL - 60, fr && !up ? '기초 콘크리트' : '바닥 구조체']].map(([x, z, t], i) => { const X = v.X([40, 180, 330, 470, 720, 860][[1, 2, 0, 3, 4, 5][i]]) - 6, Y = by + 6 + (i % 2) * 5; return F.leader(v.X(x), v.Y(z), X, Y, t, { size: 2.1, left: false, bg: true }); }).join('');
  s += title(v.X(W / 2), by + 24, '욕실 바닥·벽·문턱', n);
  // 방수 높이 전개도
  const b0 = baths[0].r, H = baths[0].f.ceiling, k = 1 / 40, ex = AREA.x + 10, ey = B - 20, sides = [b0.w, b0.h, b0.w, b0.h], tot = sides.reduce((a, q) => a + q, 0), kk = Math.min(k, 168 / tot); let x = ex, e = '';
  sides.forEach((w, i) => { const wh = i === 0 ? 1800 : 300; e += F.rect(x, ey - H * kk, w * kk, H * kk, { w: LW.main }) + F.rect(x, ey - wh * kk, w * kk, wh * kk, { fill: '#cfcfcb', w: LW.thin }) + F.text(x + w * kk / 2, ey - wh * kk + (i === 0 ? 5 : -1.5), i === 0 ? '샤워 벽 1,800 이상' : '300 이상', { size: 2.2 }) + F.dimH(x, x + w * kk, ey + 5, nf(w)); x += w * kk; });
  e += F.dimV(ey - H * kk, ey, ex - 4, nf(H)); s += F.text(ex, ey - H * kk - 4, `방수 바르는 곳: ${b0.name} 벽 네 면을 펼친 그림(회색)`, { size: 2.6, bold: true, anchor: 'start' }) + e;
  s += keyBox(202, B - 98, 132, '하자 막는 핵심', ['순서: 배관 → 바탕 물매 → 모서리 보강포 → 방수 1차·2차 → 물 채우기 시험 → 보호 → 타일', '물 채우기 시험은 48시간이 흔하다(방수공사 시방 해설 기준, 시방서 원문 확인 필요). 배수구를 막고 물 높이에 금을 긋고 사진 두 장', '모서리·배관·배수구 둘레는 보강포를 넣고 폭 100 이상 덧바른다', '1차가 마른 뒤 2차. 색이 다른 제품을 쓰면 빠진 곳이 보인다', '샤워기·수전 구멍 둘레도 방수. 벽 속 누수의 흔한 원인', '줄눈은 방수가 아니다. 물은 타일 뒤로 들어간다고 보고 만든다', '환풍기는 지붕이나 벽 밖까지. 천장 속에 버리면 곰팡이가 핀다', ...(up ? ['2층 목조·스틸 욕실은 처짐이 적은 장선 간격(@305 등)과 배관 구멍 위치를 구조도로 확인한다'] : [])], 2.4);
  return F.sheet({ id: 'D-106', no: 'D-106', title: '욕실 방수·타일 상세', scale: '1:5', project: p, body: s, notes: [`이 집 욕실: ${baths.map(b => `${b.f.name} ${b.r.name}`).join(', ')}. 다용도실·보일러실도 바닥 방수를 같이 한다.`, '방수 높이는 실무 대표값이다. 법에서 정한 숫자가 아니다.', '두꺼운 검은 선이 방수층이다. 벽에서 바닥, 문턱까지 한 번도 끊기지 않아야 한다.', '타일은 접착제를 뒤판 전체에 채운다. 두드려서 빈 소리가 나면 다시 붙인다.', '바닥 타일은 300 이하가 물매 잡기 쉽다.', '콘센트는 방적 덮개+누전차단기. 전기 공사는 등록 업체가 한다.', '세면대·손잡이 자리 벽 속에 합판 보강. 나이 들면 손잡이가 필요하다.', REF] });
}

const coldRoomIn = (p, d, r) => coldRoom(p, d, r.id);
export function ondol(p, d) {
  const B = bld(p, d); if (B.on && !B.sum.homes.length) return null; // 집이 없으면 온돌도 없다
  const sys = sysOf(p), fr = isFrame(sys), fin = p.house.finishes.floor, multi = d.floors.length > 1, n = 5; let s = '';
  const sec = (ground, y, ttl) => {
    const st = floorStack(sys, ground, fin, p.site.climate), v = view(AREA.x + 34, y, n), W = 760; let g = '';
    const r = drawStack(v, st, 10, W, 0, { first: 100 }); g += r.svg;
    const X = [], b = r.bottom;
    if (ground) { g += v.box(-70, b - 180, W + 70, 180, { h: 'concrete', w: LW.cut }) + v.ln([[0, b + 2], [W, b + 2]], { w: 0.7, dash: 'dash' }); X.push([W - 60, b + 2, 'PE 필름 0.2mm(습기 막이)'], [W - 90, b - 90, '기초 콘크리트']); }
    else if (fr) { const J = joist(p, d, 'floor'), h = J.mm, P = pitchOf(p); g += v.box(-70, b - h, W + 70, h, { w: LW.thin }); for (const x of [40, 446]) g += v.box(x, b - h, 38, h, { w: LW.cut }) + v.ln([[x, b - h], [x + 38, b]], { w: LW.hair }) + v.ln([[x + 38, b - h], [x, b]], { w: LW.hair }); g += v.box(80, b - h, 364, 140, { h: 'insul', w: LW.hair }) + v.box(486, b - h, W - 486, 140, { h: 'insul', w: LW.hair }) + v.box(-70, b - h - 35, W + 70, 12.5, { w: LW.main }) + v.dh(59, 465, b - h - 65, String(P)); X.push([460, b - 60, `장선 ${J.s.replace('x', '×')} @${P}(구조도 S-102)`], [W - 80, b - 180, '그라스울 140(위층 소리·열 막기)'], [W - 120, b - h - 29, '천장 석고보드']); }
    else { g += v.box(-70, b - 210, W + 70, 210, { h: 'concrete', w: LW.cut }); X.push([W - 90, b - 100, '콘크리트 슬래브 210']); }
    g += v.box(-70, b, 70, 260 - b, { h: 'brick', w: LW.cut }) + v.box(0, b, 10, -b, { h: 'insul', w: LW.hair }) + v.box(0, 2, 12, 75, { w: LW.main }) + v.dh(100, 300, 85, '관 간격 200', { from: 0 });
    let z = 0; const pos = [0]; st.forEach(l => { z -= l.t; pos.push(z); }); g += F.dimChain('v', pos.map(q => v.Y(q)), v.X(-95), st.map(l => nf(l.t)), { size: 2 }) + v.brk(W, 20, W, b - 200);
    g += v.labels(v.X(W) + 7, [[6, 50, '걸레받이. 바닥과 2~3 띄우고 실리콘'], [5, b / 2, '측면 완충재 10. 바닥이 늘어날 틈'], ...st.map((l, i) => [W - 180 + i * 22, r.mid[i], `${l.n} ${l.t}`]), ...X], { w: 66, top: y - 42, bottom: y + (ground ? 60 : 84) });
    return g + title(v.X(W / 2), y + (ground ? -b + 180 : fr ? -b + joist(p, d, 'floor').mm + 65 : -b + 210) / n + 10, ttl, n);
  };
  s += sec(true, AREA.y + 54, '1층 방바닥(기초 위)');
  if (multi) s += sec(false, AREA.y + 173, '위층 방바닥');
  // 배관 깔기 그림: 실제 가장 큰 방
  const rooms = d.floors.flatMap(f => f.rooms.filter(r => !ROOM_TYPES[r.type]?.noArea && r.type !== 'stairs' && r.type !== 'lift' && !coldRoomIn(p, d, r))), big = rooms.reduce((a, r) => !a || r.area > a.area ? r : a, null);
  if (big) { const bx = multi ? 262 : AREA.x + 12, by = multi ? AREA.y + 12 : 160, mw = multi ? 70 : 104, mh = multi ? 78 : 86, k = Math.min(mw / big.w, mh / big.h), W = big.w * k, H = big.h * k, hl = (() => { try { return heatModel(p, d).flatMap(x => x.loops).filter(l => l.room === big || l.room.id === big.id); } catch { return []; } })(), len = hl.length ? hl.reduce((a, l) => a + l.len, 0) / 1000 : big.area / 0.2; let g = F.rect(bx, by, W, H, { w: LW.cut });
    // 왕복(가는 관과 오는 관이 나란히) 달팽이 배관
    const st = 200 * k, loop = off => { let a = bx + off, b = by + off, c = bx + W - off, e = by + H - off; const q = [[a, by + H + 5], [a, b]]; const D = st * 2; while (c - a > D && e - b > D) { q.push([c, b], [c, e], [a + D, e]); a += D; b += D; c -= D; e -= D; if (e - b < 0 || c - a < 0) break; q.push([a, b]); } return q; };
    g += F.poly(loop(st * 0.7), { close: false, w: 0.35 }) + F.poly(loop(st * 1.7), { close: false, w: 0.35, dash: '1.2 0.6' });
    s += g + F.text(bx + W / 2, by - 3, `배관 깔기 예: ${big.name} ${big.area.toFixed(1)}㎡`, { size: 2.7, bold: true }) + F.text(bx + W / 2 + 4, by + H + 4.5, '실선=따뜻한 물 들어감, 점선=돌아옴', { size: 2.1 }) + F.text(bx + W / 2, by + H + 9, hl.length ? `관 길이 약 ${nf(len)}m, 회로 ${hl.length}개(M-103과 같은 값)` : `관 길이 약 ${nf(len)}m(넓이÷0.2m). 한 회로 80m 이하`, { size: 2.3 }); }
  const kb = ['관을 묻기 전에 수압시험. 압력계를 건 채 모르타르를 붓는다(압력값·시간은 제조사 기준)', '방통(방바닥 모르타르 붓기) 뒤 최소 일주일은 급히 데우지 않는다. 금이 간다', '벽에서 100~150 띄우고, 장롱·싱크대 밑은 관을 빼거나 간격을 넓힌다', '문턱 밑과 넓은 방은 줄눈(신축 이음)을 넣는다', '바깥벽 쪽은 간격을 150으로 좁히면 발밑이 덜 차다', '관 자리 사진을 줄자와 같이 찍는다. 나중에 못 박을 때 살린다'];
  s += multi ? keyBox(262, 196, 72, '하자 막는 핵심', kb.slice(0, 5), 2.25) : keyBox(200, 160, 134, '하자 막는 핵심', kb, 2.5);
  return F.sheet({ id: 'D-107', no: 'D-107', title: '온돌 바닥 상세', scale: '1:5', project: p, body: s, notes: [`난방: ${p.house.finishes.heating}. 바닥 마감: ${fin}.`, '온수온돌은 바탕층, 단열층, 채움층, 배관층, 마감층으로 나눈다(건축물의 설비기준 등에 관한 규칙 별표 1의7, 2026-12-30 원문 확인. 층별 두께 숫자는 별표에 없다).', '단열재는 위에서 누르는 무게를 버티는 압축강도 제품을 쓴다. 바닥이 땅에 닿으면 바탕층 아래와 옆 벽에 높이 100 이상 방수하고 단열재 위에 방습처리를 한다(같은 별표).', '온수관: 폴리에틸렌(PE-RT)이나 XL관 φ15~16, 중간 이음 없이 한 줄로.', '분배기는 문 달린 점검 자리에. 방마다 밸브를 따로 둔다.', '마루는 바닥 난방용 표시가 있는 것만 쓴다.', ...(multi && fr ? ['나무·스틸 바닥에 모르타르 40을 부으면 1㎡에 약 80kg, 성인 한 명 넘는 무게가 는다. 장선 계산에 넣어야 한다.'] : []), '가스보일러 연결은 자격 업체만 한다.', REF] });
}
