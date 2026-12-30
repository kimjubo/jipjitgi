// 상세 2: 처마·용마루 또는 파라펫(D-104), 지붕 방수와 만나는 곳(D-105)
import * as F from '../frame.js';
import { roofInsul } from '../../core/model.js';
import { view, layers, sysOf, isFrame, title, keyBox, nf, nt, REF } from './common.js';
import { wallCut } from './base.js';
import { roofFrame, pitchOf } from '../sys/struct-calc.js';
const { LW, AREA } = F, B = AREA.y + AREA.h;
const metal = f => /강판|징크|금속/.test(f), tile = f => /기와/.test(f);
/** 경사지붕 층(아래→위). 0=서까래 윗면. RC는 경사 슬래브 윗면 */
function deck(sys, fin) {
  const top = tile(fin) ? [{ n: '기와걸이 각재(가로)', t: 30, h: 'wood', gapped: true }, { n: fin, t: 45 }] : metal(fin) ? [{ n: '통기층(세로 각재) 30', t: 30, gapped: true }, { n: '지붕 합판 12', t: 12, h: 'wood' }, { n: '소음·결로 방지 매트', t: 8 }, { n: `${fin} 0.5t 이상`, t: 6, fill: '#ddd' }] : [{ n: `${fin}(제조사 최소 물매 확인)`, t: 10, fill: '#ddd' }];
  return isFrame(sys) ? [{ n: 'OSB 지붕판 11.1', t: 11, h: 'wood' }, { n: '지붕 방수시트(자착식)', t: 4, fill: '#000' }, ...top] : [{ n: '비드법 2종 220(110 두 겹, 이음 엇갈림. 두께는 에너지 검토)', t: 220, h: 'insul' }, { n: '지붕 합판 12', t: 12, h: 'wood' }, { n: '지붕 방수시트(자착식)', t: 4, fill: '#000' }, ...top];
}
/** 기울어진 띠: 바닥선 zf(x)에서 a~b 만큼 위 */
const band = (v, zf, x1, x2, a, b, o = {}) => v.pg([[x1, zf(x1) + a], [x2, zf(x2) + a], [x2, zf(x2) + b], [x1, zf(x1) + b]], { w: LW.thin, ...o });

export function eave(p, d) {
  const roof = d.mainRoof; if (!roof) return null; if (roof.type === '평지붕') return parapet(p, d);
  const sys = sysOf(p), fr = isFrame(sys), wood = sys === '목구조', L = layers(sys, true, p.site.climate), S = L.find(l => l.struct), m = roof.pitch, c = 1 / Math.hypot(1, m), RF = roofFrame(p, d).rafter, fin = p.house.finishes.roof, dk = deck(sys, fin); let s = '';
  const rd = RF.mm / c, out = L[0].x0, inn = L[L.length - 1].x1, wc = (out + inn) / 2, xe = roof.overhang > 0 ? Math.min(out, wc - roof.overhang) : out, ov = out - xe,  xi = inn + 520, dkT = dk.reduce((a, l) => a + l.t, 0) / c;
  const zf = x => m * (x - S.x0); // 서까래 아랫면 기준: 바깥 스터드 면에서 0
  const n = [10, 15, 20, 25].find(n => (xi - xe + 150) / n < 190 && (zf(xi) + rd + dkT + m * ov + 400) / n < 128) || 30, v = view(AREA.x + 14 - (xe - 100) / n, AREA.y + 10 + (zf(xi) + rd + dkT + 30) / n, n);
  // 벽 위
  const bot = -(m * ov + 380);
  s += wallCut(v, L, bot, 0);
  if (wood) for (const z of [-38, -76]) s += v.box(S.x0, z, S.t, 38, { w: LW.cut }) + v.ln([[S.x0, z], [S.x1, z + 38]], { w: LW.hair }) + v.ln([[S.x1, z], [S.x0, z + 38]], { w: LW.hair });
  if (sys === '경량철골') s += v.ln([[S.x0 + 1, -60], [S.x0 + 1, -2], [S.x1 - 1, -2], [S.x1 - 1, -60]], { w: 0.7 });
  // 서까래/경사 슬래브. 벽 위는 새부리 따내기로 앉는다
  const xs = xe + 20;
  s += v.pg([[xs, zf(xs)], [S.x0, zf(S.x0)], ...(fr ? [[S.x0, 0], [Math.min(S.x1, S.x0 + 89), 0], [Math.min(S.x1, S.x0 + 89), zf(Math.min(S.x1, S.x0 + 89))]] : []), [xi, zf(xi)], [xi, zf(xi) + rd], [xs, zf(xs) + rd]], { h: fr ? null : 'concrete', w: LW.cut });
  if (sys === '조적') s += v.box(S.x0, -250, S.t, 250, { h: 'concrete', w: LW.cut }) + [[45, 45], [145, 45], [45, 205], [145, 205]].map(([a, b]) => v.dot(S.x0 + a, -b, 7)).join('');
  if (!fr) s += v.pg([[S.x0, 0], [S.x1, 0], [S.x1, zf(S.x1)], [S.x0, zf(S.x0)]], { h: 'concrete', w: LW.thin }) + band(v, zf, xs + 40, xi, 40, 40, { w: 0.4 }) + band(v, zf, xs + 40, xi, rd - 40, rd - 40, { w: 0.4 });
  if (fr) { { const a = S.x0 + 20, b = Math.min(S.x1, S.x0 + 89), h = rd - 45 / c; s += v.pg([[a, 0], [b, 0], [b, zf(b)], [xi, zf(xi)], [xi, zf(xi) + h], [a, zf(a) + h]], { h: 'insul', gap: 1.8, w: LW.thin }); } s += v.ln([[S.x0 - 40, zf(S.x0 - 40) + rd - 40 / c], [xi, zf(xi) + rd - 40 / c]], { w: LW.main, dash: 'dash' });
    s += v.pg([[S.x0 - 11, 0], [S.x0 + 20, 0], [S.x0 + 20, zf(S.x0 + 20) + rd - 70 / c], [S.x0 - 11, zf(S.x0 - 11) + rd - 70 / c]], { h: 'wood', w: LW.main }); }
  let a = rd; const mids = [];
  dk.forEach(l => { const t = l.t / c, x1 = l.h === 'insul' ? xe + 60 : xe - (/강판|징크|기와|싱글/.test(l.n) ? 25 : 0); s += band(v, zf, x1, xi, a, a + t, { h: l.h && l.h !== 'wood' ? l.h : null, fill: l.fill, dash: null, gap: 2 }); mids.push(a + t / 2); a += t; });
  // 안쪽 천장(경사), 처마 끝
  const EP = fr ? roofInsul(sys, p.site.climate) / c : 0; s += band(v, zf, inn, xi, -EP - 28 / c, -EP) + (fr ? band(v, zf, inn, xi, -EP, 0, { h: 'insul', gap: 2 }) + v.ln([[inn, zf(inn) - EP - 3], [xi, zf(xi) - EP - 3]], { w: 0.5, dash: 'dash' }) : '');
  const zE = zf(xs); if (fr) s += v.box(xe - 5, zE - 25, 25, zf(xe) + rd - zE + 25, { h: 'wood', w: LW.main });
  const sof = fr ? zE - 12 : zf(xs) - 12; if (ov > 120 && fr) { s += v.box(xe + 20, sof, out - xe - 20, 12, { w: LW.main }); for (let q = xe + 120; q < xe + 220 && q < out - 60; q += 25) s += v.box(q, sof - 1, 12, 14, { fill: '#fff', stroke: '#fff', w: LW.hair }); s += v.box(out - 38, sof + 12, 38, 38, { h: 'wood', w: LW.thin }); }
  const gz = zf(xe) + rd - 10 + (fr ? 0 : 232 / c); if (!fr) s += v.box(xe - 5, zf(xe), 25, rd + 232 / c, { h: 'wood', w: LW.main }); s += v.ln([[xe - 8, gz], [xe - 8, gz - 110], [xe - 133, gz - 110], [xe - 133, gz - 15], [xe - 123, gz - 15]], { w: 0.6 }) + v.ln([[xe + 60, gz + 24 + m * 60], [xe - 22, gz + 10], [xe - 30, gz - 20]], { w: 0.5 });
  s += v.brk(xi, zf(xi) - EP - 80, xi, zf(xi) + a + 40) + v.brk(out - 30, bot, inn + 30, bot);
  s += (ov > 250 ? v.dh(xe, out, bot + 60, `처마 ${nf(ov)} (마감면부터. 벽 중심선부터 ${nf(roof.overhang)})`, { bg: true, from: gz - 130 }) : '') + F.text(v.X(xi - 260), v.Y(zf(xi - 260) + a + 60), `물매 ${nf(m * 10)}/10`.replace(/\d+\/10/, (m * 10).toFixed(1) + '/10'), { size: 2.5, rot: -Math.atan(m) * 180 / Math.PI });
  const col = v.X(xi) + 9, wL = Math.min(74, 335 - col - 6), q = x => zf(x), N = dk.length;
  const rows = [...dk.map((l, i) => { const x = xi - 60 - (N - 1 - i) * 45; return [x, q(x) + mids[i], l.n]; }).reverse()];
  if (fr) rows.push([xi - 260, q(xi - 260) + rd - 22 / c, '통기 통로 40 이상. 처마에서 용마루까지 이어진다'], [xi - 200, q(xi - 200) + rd / 2 - 20, wood ? `서까래 ${RF.s.replace('x', '×')} @${pitchOf(p)} + 사이 글라스울 R37(크기는 구조도)` : `스틸 서까래 ${RF.s} @406 + 사이 글라스울 R37(크기는 구조도)`], [xi - 100, q(xi - 100) - EP / 2, `비드법 2종 ${roofInsul(sys, p.site.climate)}(서까래로 새는 열 끊기)`], [xi - 60, q(xi - 60) - EP - 3, '기밀층(방습지). 이음과 전등 구멍 테이프'], [xi - 150, q(xi - 150) - EP - 18, '석고보드 2겹 19']);
  else rows.push([xi - 260, q(xi - 260) + rd / 2, `경사 콘크리트 슬래브 ${RF.mm}(대표값, 구조도 우선)`], [xi - 110, q(xi - 110) - 14, '석고보드 2겹 19']);
  s += v.labels(col, rows, { w: wL, top: AREA.y + 6, bottom: AREA.y + 86 });
  const low = [];
  if (fr) low.push([S.x0 + 70, -20, wood ? '윗깔도리 2겹(이음 엇갈림) + 허리케인 타이(바람에 지붕이 안 들리게 잡는 철물) 서까래마다' : '상부 트랙 + 서까래 연결 철물'], [S.x0 + 5, zf(S.x0) + rd * 0.4, '바람막이 판(배플). 단열재가 통기구를 안 막게']);
  if (sys === '조적') low.push([S.x0 + 95, -125, '테두리보 철근콘크리트 250(대표값). 벽돌벽 위를 한 바퀴 묶는다']);
  low.push([S.x0 + S.t / 2, bot + 90, nt(S)]);
  s += v.labels(col, low, { w: wL, top: AREA.y + 92, bottom: AREA.y + 132 });
  s += F.leader(v.X(xe - 133), v.Y(gz - 30), AREA.x + 1, v.Y(gz) - 14, '홈통 폭 125\n물매 1/200', { size: 2.1, left: false });
  if (ov > 200 && fr) s += F.leader(v.X(xe + 170), v.Y(sof), v.X(xe + 170) + 3, v.Y(sof) + 6, '통기 소핏+벌레망', { size: 2.2, left: false, bg: true });
  s += title(v.X(0) + 14, v.Y(bot) + 13, '처마', n);
  // 용마루 (아래 왼쪽) — 외쪽지붕은 높은 쪽 끝, 모임은 추녀마루에도 같은 방식
  const mono = roof.type === '외쪽', w = 560, y0 = 206 + Math.min(12, m * 12), un = [10, 15, 20].find(q => (rd + m * w + 110) / q < 54.5) || 25, u = view(AREA.x + 84, y0, un), zr = x => -m * (mono ? -Math.min(0, x) : Math.abs(x)); let g = '';
  const half = sg => { const X1 = sg < 0 ? -w : 0, X2 = sg < 0 ? 0 : w; let r = '', a = -RF.mm / c; r += band(u, zr, X1, X2, a, 0, { h: fr ? null : 'concrete', w: LW.cut }); if (fr) r += band(u, zr, sg < 0 ? X1 : 25, sg < 0 ? -25 : X2, a, -45 / c, { h: 'insul', gap: 1.8 }); if (fr) { r += band(u, zr, X1, X2, a - 50 / c, a, { h: 'insul', gap: 2 }); a -= 50 / c; } r += band(u, zr, X1, X2, a - 28 / c, a);
    a = 0; dk.forEach(l => { const g0 = 45, x1 = sg < 0 ? X1 : (fr ? g0 : 0), x2 = sg < 0 ? (fr && !mono ? -g0 : 0) : X2; r += band(u, zr, x1, x2, a, a + l.t / c, { h: l.h && l.h !== 'wood' ? l.h : null, fill: l.fill }); a += l.t / c; }); return [r, a]; };
  const [gl, A] = half(-1); g += gl; if (!mono) g += half(1)[0];
  if (fr) g += u.box(-19, -(RF.mm / c) - 25, 38, RF.mm / c + 20, { h: 'wood', w: LW.cut });
  if (mono) g += u.ln([[-160, zr(-160) + A + 6], [30, A + 6], [30, A - 230]], { w: 0.7 }) + u.box(0, -RF.mm / c - 60, 22, RF.mm / c + A + 40, { h: 'wood', w: LW.main });
  else { g += u.box(-150, zr(150) + A, 30, 26, { fill: '#bbb', w: LW.thin }) + u.box(120, zr(150) + A, 30, 26, { fill: '#bbb', w: LW.thin }) + u.ln([[-175, zr(175) + A + 24], [0, A + 42], [175, zr(175) + A + 24], [175, zr(175) + A + 4]], { w: 0.8 }); }
  g += u.brk(-w, zr(-w) - (RF.mm + 125) / c, -w, zr(-w) + A + 40) + (mono ? '' : u.brk(w, zr(w) - (RF.mm + 125) / c, w, zr(w) + A + 40));
  const uc = u.X(mono ? 40 : w) + 8;
  g += u.labels(uc, mono ? [[10, A + 6, '높은 쪽 끝 후레싱. 벽 쪽으로 150 이상 내려 덮기'], [11, -120, fr ? '마감판(페이샤)+뒤 통기 틈, 벌레망' : '마감판(페이샤)'], [-60, -120, fr ? '서까래 끝 단열을 벽 단열과 끊김 없이' : '슬래브 끝도 단열로 감싸 벽 단열과 잇는다']]
    : [[20, A + 34, '용마루 덮개. 양쪽 150 이상 덮기'], [135, zr(135) + A + 14, fr ? '통기 용마루재(물은 막고 공기는 통과)' : '밀봉재+방수 테이프'], ...(fr ? [[36, A - 10, '지붕판을 양쪽 40~50 비워 공기 길을 낸다'], [0, -150, wood ? '용마루 보 2×12 이상(크기는 구조도)' : '용마루 형강(구조도)']] : [[60, -90, '꺾이는 곳 철근 이음은 구조도']])], { w: Math.min(56, 244 - uc), top: y0 - 22, bottom: y0 + 44 });
  s += g + title(u.X(0), B - 6, mono ? '높은 쪽 지붕 끝' : roof.type === '모임' ? '용마루·추녀마루' : '용마루', un);
  s += keyBox(250, 186, 84, '하자 막는 핵심', [fr ? '처마로 들어온 공기가 용마루로 나가야 한다. 한쪽만 막혀도 겨울에 지붕 속이 젖는다' : '단열을 슬래브 바깥에 두고 벽 단열과 이어 붙인다', '방수시트는 처마에서 위로. 위 장이 아래 장을 100 이상 덮는다', '시트 끝은 처마 후레싱 위로 붙여 물이 홈통에 떨어지게', '지붕 나사는 고무 와셔까지만 조인다. 더 조이면 샌다', '지붕 일은 추락이 제일 위험하다. 비계·안전대 없이는 안 올라간다'], 2.4);
  return F.sheet({ id: 'D-104', no: 'D-104', title: '처마·용마루 상세', scale: n === un ? '1:' + n : `1:${n}, 1:${un}`, project: p, body: s, notes: [(fr ? '서까래, 용마루 보, 연결 철물은' : '슬래브 두께와 철근은') + ' 경간(기둥 사이 거리)과 눈·바람 하중으로 정한다. 구조도가 우선이다.', '눈이 많은 곳은 눈막이와 홈통 열선을 검토한다.', '지붕 단열 두께와 열관류율은 에너지 화면에서 지역 기준과 맞춘다.', ...(fr && RF.mm < 275 ? [`글라스울 R37(235)은 ${RF.mm} 서까래에 꽉 찬다. 통기 틈 40을 남기려면 서까래 위 통기 각재를 더하거나 더 큰 서까래를 쓴다.`] : []), '1.0m를 넘는 처마는 건축면적에 들어갈 수 있다. 법규 화면을 확인한다.', '지붕재는 제품마다 최소 물매가 다르다. 시방서를 받고 맞춘다.', REF] });
}

/** 평지붕: 파라펫과 배수구 */
function parapet(p, d, no = 'D-104') {
  const sys = sysOf(p), fr = isFrame(sys), L = layers(sys, true, p.site.climate), S = L.find(l => l.struct), sl = roofFrame(p, d).flat.mm, n = 10, v = view(AREA.x + 62, AREA.y + (fr ? 122 : 130), n); let s = '';
  const out = L[0].x0, inn = L[L.length - 1].x1, xr = 1150, ins = roofInsul(sys, p.site.climate), wx = S.x1, roof = [{ n: fr ? '경사 바탕 합판(물매 1/50)' : '경사 모르타르(물매 1/50)', t: 30 }, { n: '방습층', t: 3, fill: '#000' }, { n: `비드법 2종 ${ins}${fr ? '' : '(110 두 겹)'}(두께는 에너지 검토)`, t: ins, h: 'insul' }, ...(fr ? [{ n: '방수 바탕판 12', t: 12 }] : []), { n: '노출 방수시트(TPO·PVC 1.5T)', t: 6, fill: '#000' }];
  const H = 600 + roof.reduce((a, l) => a + l.t, 0); // 파라펫 600은 단면도·입면도처럼 방수층 윗면부터 잰다
  s += wallCut(v, L.filter(l => l.x1 <= wx + 1), -sl - 220, H, l => -sl - 220) + wallCut(v, L.filter(l => l.x0 >= wx - 1), -sl - 220, -sl - 28);
  s += v.box(fr ? S.x0 : S.x1, -sl, xr - (fr ? S.x0 : S.x1), sl, { h: fr ? 'insul' : 'concrete', w: LW.cut }) + v.box(inn, -sl - 28, xr - inn, 28, { w: LW.thin });
  if (fr) s += v.box(S.x0, -sl, 38, sl, { h: 'wood', w: LW.cut }) + v.box(S.x0 + 38, -18, xr - S.x0 - 38, 18, { h: 'wood', w: LW.main });
  let z = 0; const mid = []; const x1 = wx + 80; roof.forEach(l => { s += v.box(x1, z, xr - x1, l.t, { h: l.h, fill: l.fill, w: LW.thin }); mid.push(z + l.t / 2); z += l.t; });
  s += v.box(wx, 0, 80, H - 20, { h: 'insul', w: LW.thin }); const zw = z; s += v.pg([[x1, zw], [x1 + 60, zw], [x1, zw + 60]], { w: LW.thin }) + v.ln([[x1 + 320, zw], [x1 + 60, zw + 2], [x1 + 3, zw + 60], [x1 + 3, H - 4], [S.x0, H - 4]], { w: 0.8 });
  s += v.pg([[out - 25, H + 12], [x1 + 25, H - 2], [x1 + 25, H - 10], [x1 + 18, H - 10]], { fill: 'none', w: 0.2 }) + v.ln([[out - 25, H - 60], [out - 25, H + 24], [x1 + 28, H + 4], [x1 + 28, H - 60]], { w: 0.8 });
  s += v.dv(z, H, x1 + 420, nf(H - z), { bg: true }) + v.dv(0, H, out - 220, `${nf(H)} (${fr ? '장선' : '슬래브'} 윗면부터)`) + v.brk(xr, -sl - 60, xr, z + 50) + v.brk(out - 20, -sl - 220, inn + 20, -sl - 220);
  const col = v.X(xr) + 6; s += v.labels(col, [...roof.map((l, i) => [xr - 60 - (roof.length - 1 - i) * 70, mid[i], l.n]).reverse(), [xr - 420, -sl / 2, fr ? `지붕 장선 ${sl}+사이 글라스울 R37(크기는 구조도)` : `콘크리트 슬래브 ${sl}(대표값)`], [xr - 480, -sl - 14, '천장 석고보드']], { w: 335 - col - 6, top: AREA.y + 40, bottom: AREA.y + 160 });
  s += v.labels(v.X(x1 + 40) + 14, [[x1 + 20, H + 6, '두겁 후레싱. 안쪽으로 물매, 양쪽 60 이상 내려 접기'], [x1 + 3, H - 130, '방수층을 파라펫 위까지 올려 감는다'], [x1 + 30, zw + 30, '모서리 면귀 50×50(각지면 찢어진다)']], { w: 70, top: AREA.y + 6, bottom: AREA.y + 44 });
  s += title(v.X(500), v.Y(-sl - 220) + 4, '파라펫(지붕 둘레 턱)', n);
  // 배수구
  const u = view(AREA.x + 100, fr ? 229 : 233, 10); let g = u.box(-600, -sl, 545, sl, { h: fr ? 'insul' : 'concrete', w: LW.cut }) + u.box(55, -sl, 545, sl, { h: fr ? 'insul' : 'concrete', w: LW.cut }); for (const q of [-1, 1]) g += u.pg([[q * 60, 0], [q * 600, 0], [q * 600, ins + 45], [q * 260, ins + 30], [q * 60, ins * 0.5]], { h: 'insul', w: LW.thin }) + u.ln([[q * 600, ins + 49], [q * 260, ins + 34], [q * 60, ins * 0.5 + 4], [q * 52, ins * 0.5 - 30]], { w: 0.9 });
  g += u.box(-52, -sl - 60, 104, sl + 60 + ins * 0.5, { fill: '#fff', w: LW.main }) + u.pg([[-90, ins * 0.5 + 8], [-60, ins * 0.5 + 110], [60, ins * 0.5 + 110], [90, ins * 0.5 + 8]], { w: LW.main }); for (let q = -45; q <= 45; q += 22) g += u.ln([[q, ins * 0.5 + 10], [q * 0.8, ins * 0.5 + 108]], { w: LW.thin });
  g += u.labels(u.X(600) + 6, [[40, ins * 0.5 + 80, '낙엽 거르개(돔형 루프드레인)'], [150, ins * 0.5 + 22, '방수층을 배수구 안으로 물려 조임링으로 누른다. 둘레 1겹 더'], [300, ins + 38, '배수구 둘레 물매 1/50 이상'], [30, -sl - 35, '배수관 φ100, 단열재로 감싸기']], { w: 50, top: 196, bottom: B - 14 });
  s += g + title(u.X(0), B - 5, '배수구', 10) + keyBox(250, 184, 84, '하자 막는 핵심', [...(H - z < 300 ? [`지붕 바닥 위로 파라펫이 ${nf(H - z)}만 남는다. 300 이상 남게 더 높인다(권장값)`] : []), '배수구는 2곳 이상. 하나는 넘침구(오버플로)로 파라펫에 뚫는다', '방수 뒤 물 채우기 시험을 하고 사진을 남긴다. 48시간이 흔한 기준(시방서 확인)', '방수층 끝은 누름쇠로 누르고 실란트. 끝이 들뜨면 거기서 샌다', '실외기·태양광 다리는 방수층을 뚫지 않는 받침으로', '사람이 올라가면 난간 높이 1,200 이상(건축법 시행령 제40조)'], 2.4);
  return F.sheet({ id: no, no, title: '파라펫·배수구 상세', scale: '1:10', project: p, body: s, notes: ['평지붕은 "물이 고이는 지붕"이다. 물매 1/50 이상이 안전하다.', '옥상광장이나 2층 이상 노대 둘레 난간은 1.2m 이상. 건축법 시행령 제40조 제1항, 2026-12-30 검색으로 확인.', '파라펫 높이 600은 모델 기본값이다. 옥상을 쓰면 난간을 더해 1,200을 맞춘다.', ...(fr ? ['목조·스틸 평지붕은 결로 검토가 꼭 필요하다. 방습층 위치를 건축사와 정한다.'] : []), REF] });
}
/** 경사지붕 집의 1층 위 평지붕(테라스) */
export const terrace = (p, d) => d.mainRoof?.type !== '평지붕' && d.roofs.some(r => r.type === '평지붕') ? parapet(p, d, 'D-110') : null;

export function roofing(p, d) {
  const roof = d.mainRoof; if (!roof) return null; const sys = sysOf(p), fr = isFrame(sys), fin = p.house.finishes.roof, flat = roof.type === '평지붕', L = layers(sys, true, p.site.climate), S = L.find(l => l.struct); let s = '';
  const m = flat ? 0.02 : roof.pitch, c = 1 / Math.hypot(1, m), dk = flat ? [{ n: '바탕(합판 또는 모르타르)', t: 24, h: 'wood' }, { n: '방수층', t: 6, fill: '#000' }] : deck(sys, fin), dt = dk.filter(l => l.h !== 'insul');
  const strip = (v, zf, x1, x2) => { let a = 0, g = ''; const mid = []; dt.forEach(l => { g += band(v, zf, x1, x2, a, a + l.t / c, { fill: l.fill }); mid.push(a + l.t / c / 2); a += l.t / c; }); return { g, mid, a }; };
  // 1 층 순서(벗겨 보기)
  const vb = view(AREA.x + 20, AREA.y + 84, 5); let g = '', y = 0; const N = dt.length;
  dt.forEach((l, i) => { const t = Math.max(l.t, 8) * 1.7, x2 = 640 - i * (420 / N); g += vb.box(0, y, x2, t, { h: l.h, fill: l.fill, w: LW.main }); y += t + 22; });
  let yy = 0; const pts = dt.map((l, i) => { const t = Math.max(l.t, 8) * 1.7, q = [640 - i * (420 / N) - 20, yy + t / 2, `${i + 1}. ${l.n}`]; yy += t + 22; return q; });
  s += g + vb.labels(vb.X(640) + 6, pts, { w: 60, top: AREA.y + 6, bottom: AREA.y + 92 }) + title(vb.X(320), AREA.y + 112, flat ? '방수 층(전체 층은 D-104)' : '지붕 층 순서(아래부터 붙인다)', '');
  // 2 벽과 만나는 곳
  const v = view(AREA.x + 236, AREA.y + 76, 10), zf = x => -m * x * (flat ? -1 : 1), xw = Math.min(620, flat ? 620 : 330 / m), st = strip(v, zf, 0, xw); g = '';
  g += L.map(l => { const x = -(l.x0 - L[0].x0) - l.t - 0; return l.t < 5 ? '' : v.box(x, -200, l.t, 760, { h: l.h, w: l.struct ? LW.cut : LW.thin }); }).join('') + st.g;
  const A = st.a; g += v.box(-40, A - 2, 42, 180, { fill: '#fff', w: LW.hair }) + v.ln([[-19, A + 260], [-19, A + 4], [4, A + 4], [150, zf(150) + A + 4]], { w: 0.9 }) + v.brk(xw, zf(xw) - 40, xw, zf(xw) + A + 60) + v.dv(A, A + 200, 60, '150~200', { right: true, bg: true });
  g += v.labels(v.X(230) + 6, [[-19, A + 250, '투습방수지(또는 벽 방수)가 후레싱 위를 덮는다'], [-10, A + 190, '벽 마감은 지붕에서 50 이상 띄운다'], [-15, A + 90, '계단식 후레싱. 벽으로 150 이상 올림'], [120, zf(120) + A + 6, '지붕 쪽으로 100 이상 덮기']], { w: 46, top: AREA.y + 4, bottom: AREA.y + 62, size: 2.2 });
  s += g + title(v.X(120), AREA.y + 112, '지붕이 벽과 만나는 곳', 10);
  // 3 배관 관통
  const u = view(AREA.x + 62, 196, 10), zu = x => m * x * (flat ? 0 : 1), t3 = strip(u, zu, -450, 450); g = t3.g; const a3 = t3.a;
  g += u.box(-50, zu(-50) - 230, 100, 230 + a3 + 420, { w: LW.cut }) + u.box(-42, zu(-50) - 230, 84, 230 + a3 + 420, { w: LW.hair }) + u.pg([[-190, zu(-190) + a3 + 2], [190, zu(190) + a3 + 2], [58, zu(58) + a3 + 130], [-58, zu(-58) + a3 + 130]], { fill: '#ddd', w: LW.main }) + u.box(-66, a3 + 128, 132, 24, { fill: '#000', w: LW.thin }) + u.pg([[-110, a3 + 420], [110, a3 + 420], [60, a3 + 475], [-60, a3 + 475]], { w: LW.main });
  g += u.dv(a3, a3 + 420, -300, '300 이상', { bg: true }) + u.labels(u.X(450) + 5, [[60, a3 + 440, '비막이 모자+벌레망'], [50, a3 + 140, '스테인리스 조임띠+실란트'], [110, zu(110) + a3 + 60, 'EPDM 고무 슈(배관 부츠). 위쪽 날개는 지붕재 밑으로'], [160, zu(160) + a3 * 0.4, '방수시트를 관에 100 이상 올려 붙이기']], { w: 46, top: 142, bottom: 214 });
  s += g + title(u.X(0), B - 34, '배관이 뚫고 나오는 곳', 10);
  // 4 골(밸리) 또는 처마 겹침 순서
  if (!flat) { const x0 = 184, y0 = 150, W = 62, Hh = 50; g = '';
    for (let i = 0; i < 4; i++) g += F.rect(x0, y0 + Hh - 14 * (i + 1) + 1, W, 15, { fill: i % 2 ? '#fff' : '#f2f2f2', w: LW.thin }) + F.text(x0 + (i % 2 ? 14 : 34), y0 + Hh - 14 * i - 5, `${i + 1}번째 장`, { size: 2.4 }) + F.line(x0 + (i % 2 ? 40 : 20), y0 + Hh - 14 * (i + 1) + 1, x0 + (i % 2 ? 40 : 20), y0 + Hh - 14 * i, { w: LW.thin, dash: 'dash' });
    g += F.text(x0 + W / 2, y0 - 10, '위(용마루)', { size: 2.2 }) + F.text(x0 + W / 2, y0 + Hh + 4, '아래(처마)', { size: 2.2 }) + F.leader(x0 + W - 6, y0 + Hh - 13.5, x0 + W + 4, y0 + Hh - 20, '가로 겹침\n100 이상', { size: 2.2 }) + F.leader(x0 + 40, y0 + 6, x0 + W + 4, y0 + 2, '세로 이음은\n서로 600 이상\n엇갈리게', { size: 2.2 });
    s += g + title(x0 + W / 2, B - 34, '방수시트 겹치는 순서', ''); }
  s += keyBox(flat ? 200 : 268, 196, flat ? 132 : 66, '하자 막는 핵심', ['물은 항상 위에서 아래로, 겹침은 위가 아래를 덮는다', '실란트는 보조다. 접고 겹쳐서 막는 게 먼저', '지붕 구멍은 최대한 줄이고 한쪽 면에 모은다', '골(두 지붕이 만나는 홈)은 폭 600 이상 시트를 먼저 깔고 덧댄다', '비 온 다음 날 다락과 천장 속을 손전등으로 본다'], 2.3);
  return F.sheet({ id: 'D-105', no: 'D-105', title: '지붕 방수 상세', scale: '1:5, 1:10', project: p, body: s, notes: [flat ? '지붕 재료: 노출 방수시트. 화면에서 고른 지붕재는 경사지붕용이라 쓰지 않는다.' : `지붕 재료: ${fin}. 색 ${p.house.finishes.roofColor}.`, '층 순서 그림은 보기 쉽게 두께를 부풀렸다. 두께는 글자를 따른다.', '방수시트는 바탕이 마른 날, 5도 이상일 때 붙이는 제품이 많다. 시방서를 확인한다.', '못과 나사는 제품이 정한 자리에만 박는다. 골에는 박지 않는다.', '하자보수 기간과 범위를 계약서에 적는다.', '태양광을 얹을 계획이면 받침 위치와 무게를 먼저 구조도에 넣는다.', REF] });
}
