// 상세 5: 현관·데크(D-108), 계단(D-109)
import * as F from '../frame.js';
import { stairSpec, innerRect } from '../plan-parts.js';
import { view, layers, sysOf, isFrame, floorStack, stackT, drawStack, title, keyBox, nf, REF } from './common.js';
const { LW, AREA } = F, B = AREA.y + AREA.h;

export function entry(p, d) {
  const sys = sysOf(p), fr = isFrame(sys), L = layers(sys, true, p.site.climate), S = L.find(l => l.struct), FL = p.house.foundation.height, st = floorStack(sys, true, p.house.finishes.floor, p.site.climate), ST = FL - stackT(st), out = L[0].x0, inn = L[L.length - 1].x1; let s = '';
  // 현관 단면: 바깥 왼쪽
  const porch = 1200, eF = FL - 60, pz = eF - 20, nr = Math.max(1, Math.ceil(pz / 170)), rs = pz / nr, tr = 300, run = (nr - 1) * tr, x1 = out - porch - run, x2 = inn + 900, n = [10, 15, 20, 25].find(n => (x2 - x1 + 500) / n < 236 && (FL + 1250) / n < 118) || 30;
  const v = view(AREA.x + 16 - (x1 - 250) / n, AREA.y + 14 + (FL + 700) / n, n); let g = '';
  g += v.ln([[x1 - 250, 0], [x1, 0]], { w: LW.cut }) + F.hatch(v.P([[x1 - 250, 0], [x1, 0], [x1, -70], [x1 - 250, -70]]), 'earth');
  const pts = [[x1, -300]]; for (let i = 0; i < nr; i++) pts.push([x1 + i * tr, i * rs], [x1 + i * tr, (i + 1) * rs - (i === nr - 1 ? 24 : 0)]); pts.push([out - 20, pz], [out - 20, -300]);
  g += v.box(x1 - 60, -450, out - x1 + 40, 150, { h: 'gravel', w: LW.thin }) + v.pg(pts, { h: 'concrete', w: LW.cut }) + v.pg([[out - porch - 20, pz - 24], [out - 20, pz], [out - 20, pz + 0], [out - porch - 20, pz - 0]], { w: LW.thin }) + v.ln([[out - porch - 25, pz - 22], [out - 14, pz]], { w: 0.9 });
  g += v.box(out - 20, -300, 20, 300 + pz, { h: 'insul', w: LW.thin });
  g += v.box(0, -300, x2, 300 + ST, { h: 'concrete', w: LW.cut }) + v.brk(x2, -330, x2, FL + 60);
  if (out < 0) g += v.box(out, -300, -out, 300 + ST, { h: 'insul', w: LW.thin });
  const ex = inn + 520, eb = eF - 10; g += v.box(out + 40, ST, ex - out - 40, eb - 10 - ST, { w: LW.thin }) + v.box(out + 90, eb - 10, ex - out - 90, 10, { fill: '#e4e4e0', w: LW.main });
  g += v.box(ex, ST, 40, FL - ST + 8, { h: 'wood', w: LW.cut }) + drawStack(v, st, ex + 40, x2, FL, { first: 80 }).svg;
  g += v.box(S.x0 - 11, eF - 18, S.t + 11, 34, { fill: '#ccc', w: LW.cut }) + v.box(S.x0 + 20, eF + 16, 70, 620, { w: LW.cut, h: 'insul' }) + v.ln([[S.x0 + 5, eF + 8], [S.x0 - 11, eF - 4], [S.x0 - 13, pz - 2], [out - 60, pz - 4]], { w: 0.8 }) + v.brk(S.x0 - 20, eF + 636, S.x0 + 130, eF + 636);
  g += v.dh(out - porch, out, FL + 260, nf(porch) + ' 이상 권장', { from: pz + 20 }) + v.dv(eF, FL, x2 - 120, nf(FL - eF), { bg: true }) + (nr > 1 ? v.dh(x1, x1 + tr, -90, '300', { bg: true }) : '') + v.dv(0, rs, x1 - 50, nf(rs), { from: x1 }) + F.level(v.X(x2 - 330), v.Y(FL), `FL +${nf(FL)}`) + F.level(v.X(x1 - 150), v.Y(0), 'GL ±0', { left: true });
  const col = v.X(x2) + 7; g += v.labels(col, [[S.x0 + 55, eF + 420, '단열 현관문. 문틀은 열이 안 통하게 끊긴 것'], [S.x0 + 60, eF + 12, '낮은 문턱(20 이하면 걸림이 적다)+문풍지'], [ex + 20, FL - 10, '마루귀틀(현관 턱 마감)'], [inn + 260, eb - 5, '현관 타일. 청소 물이 문 쪽으로 가게 살짝 기울임'], [out - 10, ST - 60, '문 앞 바닥과 집 기초 사이 단열·신축 틈 20'], [inn + 300, ST - 80, '집 기초']], { w: 335 - col - 5, top: AREA.y + 6, bottom: AREA.y + 100 });
  g += F.leader(v.X(out - porch * 0.55), v.Y(pz), v.X(out - porch * 0.55) - 5, v.Y(pz) - 9, '바깥 타일+물매 1/50(집 반대쪽)', { size: 2.2, bg: true, left: true });
  s += g + title(v.X((x1 + x2) / 2), v.Y(-450) + 7, '현관', n);
  // 데크
  const dn = 15, dx = AREA.x + 122, u = view(dx, B - 52, dn), dt = FL - 50, D = 1500, k2 = 500; g = '';
  const top = Math.min(FL + 420, 900); L.filter(l => l.t >= 5).forEach(l => { g += u.box(l.x0 - out, ST, l.t, top - ST, { h: l.h, w: l.struct ? LW.cut : LW.thin }); }); g += u.box(-out, -300, 300, 300 + ST, { h: 'concrete', w: LW.cut }) + (out < 0 ? u.box(0, -300, -out, 300 + ST, { h: 'insul', w: LW.thin }) : '');
  g += u.ln([[-D - 250, -25], [-15, 0]], { w: LW.cut }) + F.hatch(u.P([[-D - 250, -30], [-10, -5], [-10, -70], [-D - 250, -90]]), 'earth');
  const jh = Math.min(140, Math.max(60, dt - 60)), bz = dt - 25 - jh; for (const x of [-D + 80, -260]) { g += u.pg([[x - 150, -k2], [x + 150, -k2], [x + 110, 40], [x - 110, 40]], { h: 'concrete', w: LW.cut }) + u.box(x - 60, 40, 120, 10, { fill: '#000', w: LW.thin }); if (bz > 60) g += u.box(x - 45, 50, 90, bz - 50, { h: 'wood', w: LW.main }); }
  g += u.box(-D, bz, D - 15, jh, { h: 'wood', w: LW.main }); for (let x = -D - 20; x < -130; x += 126) g += u.box(x, dt - 25, 120, 25, { w: LW.main, fill: '#eee' }); 
  g += u.dv(dt, FL, 420, nf(FL - dt), { right: true }) + u.ln([[-14, FL], [420, FL]], { w: LW.hair, dash: 'dash' }) + u.dv(-k2, 0, -D - 200, '어는 깊이 이상') + u.brk(-10, top, 280, top);
  const dc = u.X(300) + 12; g += u.labels(dc, [[8, top - 160, '바깥벽 마감'], [-300, dt - 10, '데크판. 판 사이 5~6 띄움(물 빠짐, 늘어남)'], [-7, dt - 40, '벽과 15 이상 띄운다'], [-400, bz + jh / 2, '장선 @400~450 방부목 또는 아연도금 각관'], ...(bz > 60 ? [[-215, 90, '받침(기둥 철물). 나무가 콘크리트에 안 닿게']] : []), [-200, -k2 / 2, '독립 기초. 어는 깊이까지']], { w: 60, top: 168, bottom: B - 14 });
  s += g + title(u.X(-D / 2), B - 6, '데크', dn);
  s += keyBox(232, 166, 102, '하자 막는 핵심', ['데크를 집 벽에 못으로 붙이지 않는다. 따로 세우면 벽이 안 썩는다', '데크 윗면은 1층 바닥보다 50 이상 낮게. 비가 들이쳐도 문턱을 못 넘는다', '현관 앞 처마나 캐노피를 1,000쯤 내밀면 문과 문턱이 오래 간다', '데크 밑 흙에 잡초매트+쇄석. 물이 고이면 벌레와 곰팡이', '나사는 스테인리스 또는 아연도금. 검은 나사는 녹물이 흐른다', '지붕이나 기둥 있는 데크는 면적에 들어갈 수 있다. 짓기 전에 확인'], 2.4);
  return F.sheet({ id: 'D-108', no: 'D-108', title: '현관·데크 상세', scale: n === dn ? '1:' + n : `1:${n}, 1:${dn}`, project: p, body: s, notes: [rs < 60 ? '현관 앞이 땅과 거의 같은 높이다. 빗물이 들어오기 쉬우니 1층 바닥을 더 높이거나 문 앞에 배수구를 둔다.' : `바깥 땅에서 현관 앞까지 ${nr}단, 한 단 ${nf(rs)}mm.`, '문 앞 평평한 자리는 1,200 이상이면 짐 들고 문 열기 편하다. 휠체어까지 보면 1,500.', '현관 바닥과 거실 바닥 차이는 60으로 그렸다. 나이 든 가족이 있으면 더 줄인다.', '타일은 거친 면(논슬립). 겨울에 미끄럽다.', '현관문 위 센서등, 초인종, 도어록 전선을 벽 덮기 전에 뺀다.', '데크 기초도 어는 깊이보다 얕으면 겨울에 들린다.', REF] });
}

/** 계단 계산. 평면도·단면도와 같은 stairSpec을 쓴다. 계단실이 없으면 디딤판 270으로 어림 */
export function stairCalc(H, room, f) {
  const I = room && innerRect(room, f), sp = room ? stairSpec(room, I, H) : { n: Math.max(2, Math.ceil(H / 180)), tread: 270, turn: false };
  const L = I && Math.max(I.w, I.h), W = I && Math.min(I.w, I.h), risers = sp.n, tread = sp.tread, treads = risers - 1, up = Math.ceil(risers / 2) - 1; // up=ㄷ자 첫 줄 디딤판 수
  return { H, risers, rise: H / risers, tread, treads, up, run: treads * tread, turn: sp.turn, shape: sp.turn ? '꺾인 계단(ㄷ자)' : '곧은 계단', width: sp.turn ? W / 2 - 50 : W || 900, gap: 100, need: sp.turn ? up * tread + W / 2 : treads * tread, L, W };
}
export function stair(p, d) {
  if (d.floors.length < 2) return null;
  const sys = sysOf(p), fr = isFrame(sys), f = d.floors[0], room = f.rooms.find(r => r.type === 'stairs'), c = stairCalc(f.height, room, f), steep = Math.atan(c.rise / c.tread) * 180 / Math.PI, slab = fr ? 300 : 320; let s = '';
  const n = [20, 25, 30, 40, 50].find(n => (c.run + 1700) / n < 236 && (c.H + 1300) / n < 150) || 60, v = view(AREA.x + 12 + 700 / n, AREA.y + 16 + (c.H + 1050) / n, n), T = c.tread, R = c.rise, m = R / T; let g = '';
  g += v.box(-700, -120, c.run + 1500, 120, { h: fr ? null : 'concrete', w: LW.cut }) + v.box(c.run, c.H - slab, 800, slab, { h: fr ? 'wood' : 'concrete', w: LW.cut });
  const pts = [[0, 0]]; for (let i = 0; i < c.risers; i++) { pts.push([i * T, i * R], [i * T, (i + 1) * R]); } pts.push([c.run, c.H]);
  const th = fr ? 130 : 150, off = th * Math.hypot(1, m); // 아랫면
  const low = [[c.run, c.H - R - off], [Math.max(0, off / m), 0]]; g += v.pg([...pts, ...low], { h: fr ? null : 'concrete', w: LW.cut });
  for (let i = 0; i < c.treads; i++) g += v.box(i * T - 25, (i + 1) * R - 30, T + 25, 30, { fill: '#e4e4e0', w: LW.main });
  const rail = x => R + x * m + 900; g += v.ln([[0, rail(0)], [c.run, rail(c.run)], [c.run + 700, c.H + 1100 - 0]].slice(0, 2), { w: 0.9 }) + v.ln([[c.run + 40, c.H], [c.run + 40, c.H + 1000]], { w: 0.6 }); for (let x = 60; x < c.run; x += Math.max(110, 1.6 * n)) g += v.ln([[x, Math.floor(x / T) * R + R], [x, rail(x)]], { w: LW.thin });
  const hx = Math.min(c.run - 60, Math.max(0, c.run - (2100 - 0) / m + 0)), hr = c.H - slab - ((Math.floor((c.run - 30) / T) + 1) * R); // 윗바닥 끝 바로 밑
  g += v.dv(0, c.H, c.run + 640, `층높이 ${nf(c.H)}`, { bg: true }) + v.dh(0, c.run, -330, `${c.turn ? '계단참을 한 칸으로 셈: ' : '디딤판 '}${c.treads}개 × ${nf(T)} = ${nf(c.run)}`, { from: -120 }) + v.dv(0, R, -160, nf(R, 1), { from: 0 }) + v.dv(R + 0, rail(0), -20, '900', { bg: true });
  const mid = c.run * 0.55; g += v.ln([[mid, Math.ceil(mid / T) * R], [mid, Math.ceil(mid / T) * R + 2100]], { w: LW.hair, dash: 'dash' }) + F.dimV(v.Y(Math.ceil(mid / T) * R + 2100), v.Y(Math.ceil(mid / T) * R), v.X(mid), '머리 위 2,100 이상 비우기', { bg: true });
  s += g + title(v.X(c.run / 2), v.Y(-330) + 9, c.turn ? '계단 단면(한 줄로 펼친 그림)' : '계단 단면', n);
  // 계산표
  const tx = 256, tb = F.table(tx, AREA.y + 4, [{ w: 40, label: '항목' }, { w: 38, label: '값', align: 'middle' }], [['오를 높이(1층 층고)', nf(c.H)], ['단수(오르는 횟수)', c.risers + '단'], ['한 단 높이', R.toFixed(1)], ['디딤판 깊이', nf(T)], ['필요한 길이', nf(c.need)], ['경사', steep.toFixed(0) + '도'], ['2×높이+깊이 (600~650이 편함)', nf(2 * R + T)], ['계단실 안 치수', room ? `${nf(c.L)} × ${nf(c.W)}` : '계단실 없음'], ['모양', c.shape], ['계단 폭', nf(c.width)]], { size: 2.4 }); s += tb.svg;
  let ky = AREA.y + 10 + tb.h; const warn = !room ? '평면에 계단실이 없다. 1층과 2층 같은 자리에 계단 방을 넣는다' : T < 250 ? `디딤판이 ${nf(T)}로 좁아 발이 헛디딘다. 디딤판 270이 되려면 곧은 계단은 안쪽 길이 ${nf(c.treads * 270)}, ㄷ자는 안쪽 폭 1,700과 길이 ${nf(c.up * 270 + 850)}쯤 필요하다` : c.width < 750 ? '폭이 750보다 좁다. 가구를 못 올린다' : '';
  if (warn) { const kw = keyBox(tx, ky, 78, '먼저 고칠 것', [warn], 2.6); s += kw; ky += 16 + F.wrap(warn, 70 / 2.6).length * 3.6; }
  s += keyBox(tx, ky, 78, '안 다치는 계단', ['한 단 높이는 전부 같게. 5mm만 달라도 발이 걸린다', '마감 두께(1층 바닥, 2층 바닥)를 뺀 높이로 다시 나눈다', '난간 살 사이는 100 이하. 아이 머리가 안 빠지게(권장값)', '디딤판 끝 미끄럼 막이+발밑 조명', fr ? '디딤판은 접착제+나사. 못만 쓰면 삐걱거린다' : '콘크리트 단은 마감 두께를 뺀 치수로 거푸집을 짠다', '계단 옆면 옆판은 바닥 난방 뒤에 붙인다'], 2.35);
  // 평면 모양
  { const U = c.turn, nt = U ? c.up : c.treads, w = c.width, PL = c.need, PW = U ? 2 * w + c.gap : w, k = Math.min(70 / PL, 40 / PW), x0 = tx + 5, y0 = 208; let q = F.rect(x0, y0, PL * k, PW * k, { w: LW.cut });
    for (let i = 1; i <= nt; i++) q += F.line(x0 + i * T * k, y0, x0 + i * T * k, y0 + PW * k, { w: LW.thin }); if (U) q += F.rect(x0, y0 + w * k, nt * T * k, 100 * k, { fill: '#fff', w: LW.main });
    const a = y0 + (U ? 1.5 * w + 100 : w / 2) * k, e = U ? [[x0 + 2, a], [x0 + (PL - w / 2) * k, a], [x0 + (PL - w / 2) * k, y0 + w / 2 * k], [x0 + 2, y0 + w / 2 * k]] : [[x0 + 2, a], [x0 + PL * k - 1, a]], z = e[e.length - 1], dr = U ? 1 : -1;
    q += F.poly(e, { close: false, w: LW.main }) + F.circle(x0 + 2, a, 0.8, { fill: '#000' }) + F.poly([[z[0], z[1]], [z[0] + dr * 2.4, z[1] - 1], [z[0] + dr * 2.4, z[1] + 1]], { fill: '#000', w: LW.hair }) + F.text(x0 + 5, a - 1.2, '오름', { size: 2.2, anchor: 'start', bg: true });
    s += q + F.dimH(x0, x0 + PL * k, y0 + PW * k + 5, nf(PL), { from: y0 + PW * k }) + F.dimV(y0, y0 + PW * k, x0 - 4, nf(PW), { from: x0 }) + F.text(x0 + PL * k / 2, y0 - 4, `평면: ${c.shape}(벽 안쪽 치수)`, { size: 2.6, bold: true }); }
  // 디딤판 확대
  const u = view(AREA.x + 40, B - 16, 5), z0 = 0; g = '';
  if (v.Y(-330) + 22 < B - 72) { const RR = Math.min(R, 185); g += u.box(0, 0, 300, 40, { h: 'wood', w: LW.cut }) + u.box(25, 40, 18, RR - 40, { h: 'wood', w: LW.main }) + u.box(0, RR, 300, 30, { h: 'wood', w: LW.cut }) + u.box(6, RR + 30, 30, 4, { fill: '#000', w: LW.thin }) + u.dh(0, 25, RR + 60, '25', { from: RR + 36 }) + u.dv(40, RR + 30, -60, nf(R), { from: 0 }) + u.labels(u.X(300) + 8, [[20, RR + 32, '미끄럼 막이'], [150, RR + 15, '디딤판 집성목 30'], [34, RR / 2 + 20, '챌판 18'], [120, 20, '아래 단 디딤판']], { w: 60, top: B - 62, bottom: B - 8 }); s += g + F.text(u.X(60), B - 9, '디딤판 끝(코) 확대  S = 1 : 5', { size: 2.8, bold: true }).replace(/y="[^"]+"/, `y="${B - 7}"`); }
  return F.sheet({ id: 'D-109', no: 'D-109', title: '계단 상세', scale: '1:' + n, project: p, body: s, notes: ['피난·방화구조 규칙 제15조(계단): 연면적 200㎡ 초과 건물에 적용. 머리 위 높이 2.1m 이상, 높이 1m를 넘으면 양옆 난간이나 벽, 3m마다 계단참. 2026-12-30 검색으로 확인, 현행 원문 재확인 필요.', `이 집 연면적 ${d.areas.gross.toFixed(0)}㎡. ${d.areas.gross > 200 ? '200㎡를 넘으니 위 규칙을 꼭 맞춘다.' : '200㎡ 이하라 의무가 아니어도 같은 기준으로 짓는 게 안전하다.'}`, '한 단 180 이하, 디딤판 260 이상은 편하게 오르내리기 위한 권장값이다.', fr ? '계단 옆 보(스트링어) 크기와 매다는 철물은 구조도 우선.' : '계단 슬래브 두께와 철근은 구조도 우선.', '2층 계단 구멍 둘레 난간은 1,200을 권장한다. 바깥 노대·옥상은 1.2m 이상이 의무(건축법 시행령 제40조).', '계단참(중간 쉼 바닥) 길이는 계단 폭 이상으로 한다.', REF] });
}
