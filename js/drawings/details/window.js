// 상세 3: 창호 둘레 방수(D-103)
import * as F from '../frame.js';
import { view, layers, sysOf, isFrame, title, keyBox, REF } from './common.js';
const { LW, AREA } = F, B = AREA.y + AREA.h;

/** 창틀 단면. (x,z)=왼쪽 아래, 깊이 dep, 높이 65. up=유리가 위로 */
function frameCut(v, x, z, dep, up) {
  const h = 65, g = v.box(x, z, dep, h, { w: LW.cut }) + v.box(x + 6, z + 6, dep / 2 - 9, h - 12, { w: LW.thin }) + v.box(x + dep / 2 + 3, z + 6, dep / 2 - 9, h - 12, { w: LW.thin }), s0 = up ? z + h : z - 60, gx = x + dep / 2 - 20;
  let s = g + v.box(x + dep / 2 - 34, s0, 68, 60, { w: LW.main }); const a = up ? s0 + 40 : s0 + 20, b = up ? a + 110 : a - 110;
  for (const q of [0, 17, 34]) s += v.ln([[gx + q, a], [gx + q, b]], { w: LW.cut }) + v.ln([[gx + q + 5, a], [gx + q + 5, b]], { w: LW.cut });
  return s + v.ln([[gx - 6, b], [gx + 46, b]], { w: LW.hair });
}
/** 창을 끼우는 자리: 뼈대 집은 OSB 바깥면, 콘크리트·조적은 구조체에서 단열재 쪽으로 50 */
const seatX = (sys, S) => isFrame(sys) ? S.x0 - 11 : S.x0 - 50;

export function windowDetail(p) {
  const sys = sysOf(p), fr = isFrame(sys), wood = sys === '목구조', L = layers(sys, true, p.site.climate), S = L.find(l => l.struct), out = L[0].x0, inn = L[L.length - 1].x1, dep = 110, fx = seatX(sys, S), n = 5; let s = '';
  const ei = L.filter(l => /외단열|단열재/.test(l.name))[0], ox = AREA.x + 6 - (out - 40) / n, col = ox + inn / n + 9, cw = Math.min(62, 208 - col);
  const T = l => l.t >= 5, wx = L.find(l => l.name === '투습방수지')?.x0;
  // 창 위(상부)
  const v = view(ox, AREA.y + 78, n), hi = 330; let g = '';
  L.filter(T).forEach(l => { const z0 = l.x1 <= fx + 1 ? (/외장|벽돌/.test(l.name) && l === L[0] ? 12 : /통기|공기/.test(l.name) ? 12 : 0) : l.x0 >= inn - 20 ? -12 : 0; g += v.box(l.x0, z0, l.t, hi - z0, { h: l.struct && fr ? null : l.h, w: l.struct ? LW.cut : LW.thin }); });
  if (fr) g += v.box(S.x0, 0, S.t, 38, { w: LW.cut }) + v.box(S.x0, 38, S.t, 184, { h: 'wood', w: LW.cut }) + v.box(S.x0, 222, S.t, hi - 222, { h: 'insul', w: LW.main });
  else if (sys === '조적') g += v.box(S.x0, 0, S.t, 200, { h: 'concrete', w: LW.cut }) + v.dot(S.x0 + 45, 45, 7) + v.dot(S.x1 - 45, 45, 7) + v.dot(S.x0 + 45, 155, 5) + v.dot(S.x1 - 45, 155, 5) + v.ln([[out + 8, 90], [out + 8, 6], [out + 88, 6]], { w: 0.9 });
  else g += v.ln([[S.x0 + 40, hi], [S.x0 + 40, 40], [S.x1 - 40, 40], [S.x1 - 40, hi]], { w: 0.4 });
  g += frameCut(v, fx, -10 - 65, dep, false) + v.box(fx + dep, -10, Math.max(0, S.x1 - fx - dep), 10, { fill: '#ccc', w: LW.hair }) + v.box(fx + 10, -10, dep - 20, 10, { fill: '#ccc', w: LW.hair });
  g += v.box(fx + dep, -30, inn - fx - dep + 14, 18, { w: LW.main, h: 'wood' }) + v.box(inn, -30, 14, 80, { w: LW.main });
  const wrb = wx ?? S.x0; g += v.ln([[wrb - 2, 130], [wrb - 2, 6], [out - 14, -6], [out - 14, -22]], { w: 0.8 }) + v.ln([[wrb - 5, hi], [wrb - 5, 30]], { w: LW.main, dash: 'dash' }) + v.brk(out - 15, hi, inn + 15, hi);
  g += v.labels(col, [[wrb - 5, 250, fr ? '투습방수지가 후레싱 위를 덮는다' : '구조체 바깥 방수막이 후레싱 위를 덮는다'], [out - 10, -5, '상부 물끊기 후레싱. 창보다 양쪽 25 길게, 밖으로 물매'], [S.x0 + 70, fr ? 120 : 100, fr ? (wood ? '인방(헤더). 크기는 S-102' : '인방 스틸 헤더. 크기는 S-102') : sys === '조적' ? '철근콘크리트 인방보 200, 양쪽 200 이상 걸침(구조도 우선). 바깥 벽돌은 ㄱ형강 받침' : '인방부 철근 보강, 모서리 45도 보강근 D13'], [fx + 60, -5, '저팽창 우레탄폼+안쪽 기밀 테이프(틈 10)'], [fx + dep / 2 + 10, -125, '유리(삼중 또는 복층 로이)'], [inn - 30, -21, '창 둘레 마감틀(문선)']], { w: cw, top: AREA.y + 6, bottom: AREA.y + 116 });
  s += g + title(v.X((out + inn) / 2), AREA.y + 131, '창 위', n);
  // 창 아래(하부)
  const u = view(ox, B - 70, n), lo = -250; g = '';
  L.filter(T).forEach(l => { const z1 = l.x1 <= fx + 1 ? (l === L[0] || /통기|공기/.test(l.name) ? -34 : -12) : 0; g += u.box(l.x0, lo, l.t, z1 - lo, { h: l.struct && fr ? null : l.h, w: l.struct ? LW.cut : LW.thin }); });
  if (fr) g += u.box(S.x0, -38, S.t, 38, { w: LW.cut }) + u.box(S.x0, lo, S.t, -38 - lo, { h: 'insul', w: LW.main }) + u.pg([[S.x0 - 11, 0], [S.x1, 0], [S.x1, 14]], { h: 'wood', w: LW.main });
  else g += u.pg([[S.x0, 0], [S.x1, 0], [S.x1, 14]], { w: LW.main });
  const wz = 18; g += frameCut(u, fx, wz, dep, true) + u.ln([[S.x1 - 4, 60], [S.x1 - 4, 16], [S.x0 - 13, 2], [wrb - 4, -4], [wrb - 4, -150]], { w: 0.9 });
  g += u.pg([[fx + 4, wz - 2], [fx + 4, wz - 9], [out - 42, -26], [out - 42, -46], [out - 38, -46], [out - 38, -22]], { fill: '#ddd', w: LW.main }) + u.ln([[wrb - 7, -60], [wrb - 7, lo]], { w: LW.main, dash: 'dash' });
  g += u.box(fx + dep, wz + 16, inn + 25 - fx - dep, 20, { w: LW.main, h: 'wood' }) + u.brk(out - 15, lo, inn + 15, lo) + u.dh(out - 42, out, -80, '40', { from: -48 });
  g += u.labels(col, [[fx + dep / 2 + 10, 165, '유리'], [inn - 40, wz + 26, '안쪽 창대(인조대리석 또는 목재)'], [S.x1 - 6, 40, '방수 자착시트를 안쪽으로 30 이상 접어 올린다(뒷댐)'], [S.x0 + 70, 5, `경사 받침(밖으로 물매 1/10). 물이 들어와도 밖으로 나간다`], [out - 20, -26, '바깥 창대 후레싱. 끝은 벽보다 40 내밀고 물끊기 홈'], [wrb - 7, -170, fr ? '투습방수지는 자착시트 밑으로 끼운다' : '구조체 바깥 방수막은 자착시트 밑으로'], ...(ei ? [[(ei.x0 + ei.x1) / 2, -210, `${ei.name} ${ei.t}`]] : [])], { w: cw, top: AREA.y + 142, bottom: B - 14 });
  s += g + title(u.X((out + inn) / 2), B - 6, '창 아래', n);
  // 창 옆 (수평 단면): 바깥이 아래
  const rx = 226, W = view(rx, AREA.y + 14 + (inn - out + 20) / 10, 10); g = ''; const y = x => x - out; // 벽 두께를 위로
  L.filter(T).forEach(l => { g += W.box(-0, y(l.x0), 380, l.t, { h: l.struct && fr ? 'insul' : l.h, w: l.struct ? LW.cut : LW.thin }); });
  if (fr) for (const q of [0, 38]) g += W.box(q, y(S.x0), 38, S.t, { w: LW.cut }) + W.ln([[q, y(S.x0)], [q + 38, y(S.x1)]], { w: LW.hair });
  g += W.box(-75, y(fx), 65, dep, { w: LW.cut }) + W.box(-135, y(fx) + dep / 2 - 34, 60, 68, { w: LW.main }); for (const q of [0, 17, 34]) g += W.ln([[-115, y(fx) + dep / 2 - 20 + q], [-250, y(fx) + dep / 2 - 20 + q]], { w: 0.4 });
  g += W.box(-10, y(fx) + 10, 10, dep - 20, { fill: '#bbb', w: LW.hair }) + W.ln([[4, y(S.x1)], [-2, y(S.x1)], [-2, y(fx) - 4], [120, y(fx) - 4]], { w: 0.8 }) + W.brk(380, y(out) - 15, 380, y(inn) + 15);
  g += W.tx(-170, y(out) + 20, '바깥', { size: 2.2 }) + W.tx(-170, y(inn) - 10, '실내', { size: 2.2 }) + W.labels(W.X(380) + 5, [[100, y(fx) - 4, '자착 방수테이프 폭 100 이상, 창틀 날개 위로'], [-5, y(fx) + 40, '틈 10: 폼+백업재+실란트'], ...(fr ? [[20, y(S.x1) - 20, '스터드 2겹(킹+잭)']] : [])], { w: 60, top: AREA.y + 6, bottom: AREA.y + 14 + (inn - out + 20) / 10 + 6, size: 2.2 });
  const jy = AREA.y + 14 + (inn - out + 20) / 10; s += g + title(W.X(60), jy + 12, '창 옆(수평 단면)', 10);
  // 붙이는 순서
  const oy = jy + 32, bw = 34, bh = 34, gx = 8, st = [['1 개구부 정리', fr ? '창 자리 자르고 천 끝을 안으로 접기' : '모서리 깨진 곳 메우고 먼지 닦기'], ['2 아래 시트', '바닥 시트를 양옆 150 이상 올려 붙이기'], ['3 창 끼우기', '수평·수직·대각선 재고 고정'], ['4 옆 테이프', '아래 시트 위로 덮어 내리기'], ['5 위 후레싱+테이프', '옆 테이프 위로 덮기'], ['6 방수지 내리기', '위쪽 방수지를 후레싱 위로 덮고 테이프']];
  s += F.text(210, oy - 3, '붙이는 순서: 아래 → 옆 → 위. 바꾸면 샌다', { size: 3, bold: true, anchor: 'start' });
  st.forEach(([t, c], i) => { const x = 210 + (i % 3) * (bw + gx), y0 = oy + 2 + Math.floor(i / 3) * (bh + 21), a = x + 9, b = y0 + 9, w = 16, h = 15, bk = '#000', gr = '#bbb'; let q = F.rect(x, y0, bw, bh, { w: LW.thin, fill: '#f6f6f4' });
    if (i >= 0) q += F.rect(a, b, w, h, { fill: '#fff', w: LW.main });
    if (i >= 1) q += F.poly([[a - 3, b + h - 4], [a, b + h - 4], [a, b + h], [a + w, b + h], [a + w, b + h - 4], [a + w + 3, b + h - 4], [a + w + 3, b + h + 4], [a - 3, b + h + 4]], { fill: i === 1 ? bk : gr, w: LW.thin });
    if (i >= 2) q += F.rect(a + 0.6, b + 0.6, w - 1.2, h - 1.2, { w: i === 2 ? 0.9 : LW.main }) + F.line(a + w / 2, b + 0.6, a + w / 2, b + h - 0.6, { w: LW.main });
    if (i >= 3) for (const X of [a - 3, a + w]) q += F.rect(X, b - 2.5, 3, h + 4, { fill: i === 3 ? bk : gr, w: LW.thin });
    if (i >= 4) q += F.rect(a - 4.5, b - 4, w + 9, 4, { fill: i === 4 ? bk : gr, w: LW.thin });
    if (i === 0) q += F.line(a, b, a - 4, b - 4, { w: LW.thin, dash: 'dash' }) + F.line(a + w, b, a + w + 4, b - 4, { w: LW.thin, dash: 'dash' });
    if (i === 5) q += F.poly([[x, y0], [x + bw, y0], [x + bw, b - 1.6], [x, b - 1.6]], { fill: '#fff', w: LW.main }) + F.text(x + bw / 2, y0 + 4.8, fr ? '투습방수지' : '방수막', { size: 2.1 });
    s += q + F.text(x, y0 + bh + 4, t, { size: 2.4, bold: true, anchor: 'start' }) + F.wrap(c, 17).map((r, j) => F.text(x, y0 + bh + 7.6 + j * 3, r, { size: 2, anchor: 'start' })).join(''); });
  s += keyBox(210, oy + 116, 124, '하자 막는 핵심', ['창 아래는 테이프로 완전히 막지 않는다. 들어온 물이 나갈 길을 남긴다', '실리콘은 마지막 줄이지 방수가 아니다. 5~10년이면 갈라진다', '창 고정 뒤 문이 저절로 움직이면 수평이 틀어진 것. 폼을 쏘기 전에 고친다', '외장 덮기 전에 호스로 아래부터 5분씩 물을 뿌려 안쪽을 본다', '창틀 물구멍을 실리콘이나 미장으로 막지 않는다'], 2.35);
  return F.sheet({ id: 'D-103', no: 'D-103', title: '창호 둘레 방수 상세', scale: '1:5, 1:10', project: p, body: s, notes: ['집에서 비가 새는 곳은 대부분 벽 한가운데가 아니라 창 둘레다. 이 장을 시공자와 같이 읽는다.', ...(fr ? ['투습방수지: 비는 막고 벽 속 습기는 내보내는 천.'] : ['콘크리트·조적 집은 창틀 둘레를 기밀·방수 테이프와 발포 단열재로 이어서 단열이 끊기지 않게 한다.']), '후레싱: 물길을 바깥으로 꺾어 주는 얇은 금속판.', '창틀은 단열재와 같은 줄에 놓는다. 안쪽으로 밀리면 둘레에 결로가 생긴다.', '창 규격과 개수는 창호도(A-501~)를 본다.', '테이프는 바탕 먼지를 닦고 프라이머를 바른 뒤 롤러로 누른다. 기온 조건은 제품 시방서를 따른다.', '붙이는 순서와 치수는 일반 시공법이다. 창 제조사 설명서가 우선.', REF] });
}
