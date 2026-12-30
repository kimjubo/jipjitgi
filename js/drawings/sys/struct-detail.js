// S-301 배근·접합 상세. view(): details/common.js 의 실제 mm → 종이 변환을 같이 쓴다.
import { LW, AREA, line, rect, text, sheet, table } from '../frame.js';
import { wallThickness } from '../../core/model.js';
import { view, title, nf } from '../details/common.js';
import { slabTop, isFrame, sysOf, pitchOf } from './struct-calc.js';
const BAR = { w: .5 }, XX = AREA.x, YY = AREA.y;
const barRow = (v, x1, x2, z, step, r) => { let s = ''; for (let x = x1; x <= x2 + 1; x += step) s += v.dot(x, z, r); return s; };

/** 1 기초 끝 배근 */
function edge(p) {
  const F = p.house.foundation, mat = /매트|온통/.test(F.type), T = mat ? F.thick || 300 : 150, top = slabTop(p), D = F.depth, n = [15, 20, 25, 30].find(n => (top + D + 260) / n < 100) || 40, v = view(XX + 34, YY + 14 + (top + 60) / n, n), R = 78 * n - 20, c = 80; let s = '';
  if (mat) { const w = 450; s += v.pg([[0, top], [R, top], [R, top - T], [w, top - T], [w, -D], [0, -D]], { h: 'concrete', w: LW.cut });
    s += v.ln([[c, -D + c], [c, top - 50], [R, top - 50]], BAR) + v.ln([[w - c, top - T + c - 250], [w - c, top - T + c], [R, top - T + c]], BAR) + v.ln([[c + 15, -D + c], [w - c, -D + c], [w - c, top - 65], [c + 15, top - 65], [c + 15, -D + c]], { w: LW.main }) + barRow(v, w + 80, R - 120, top - 62, 200, 8) + barRow(v, w + 80, R - 120, top - T + c + 14, 200, 8);
    for (const x of [c + 30, w / 2, w - c - 16]) s += v.dot(x, -D + c + 16, 9) + v.dot(x, top - 82, 9);
    s += v.box(-80, -D - 50, w + 160, 50, { w: LW.thin }) + v.box(w + 60, top - T - 50, R - w - 60, 50, { w: LW.thin });
    s += v.labels(v.X(R) + 5, [[R - 200, top - 50, `윗철근 D13@200 양방향. 덮임 40~50`], [R - 350, top - T + c, `아랫철근 D13@200 양방향. 흙 쪽 덮임 75~80`], [w - c, -D * .55, '띠철근 D10@200'], [w / 2, -D + c + 16, '둘레 보강 6-D13(위 3, 아래 3)'], [w + 40, -D - 25, '버림 콘크리트 50, 밑에 잡석 200']], { w: 38, top: v.Y(top) - 2, bottom: v.Y(-D) + 8 }) + v.dh(0, w, -D - 130, nf(w)); }
  else { const t = sysOf(p) === '조적' ? wallThickness('조적', true, p.site.climate) - 19 : 200, w = Math.max(600, t + 300), a = (w - t) / 2; // 조적은 겉벽돌까지 받치는 폭(D-101)
    s += v.pg([[a, top], [R, top], [R, top - T], [a + t, top - T], [a + t, -D + 250], [w, -D + 250], [w, -D], [0, -D], [0, -D + 250], [a, -D + 250]], { h: 'concrete', w: LW.cut }) + v.box(-80, -D - 50, w + 160, 50, { w: LW.thin });
    s += v.ln([[c, -D + c + 60], [c, -D + c], [w - c, -D + c], [w - c, -D + c + 60]], BAR) + [c + 40, w / 2, w - c - 40].map(x => v.dot(x, -D + c + 15, 9)).join('') + v.ln([[a + 45 + 180, -D + c + 25], [a + 45, -D + c + 25], [a + 45, top - 45], [R, top - 45]], BAR) + v.ln([[a + t - 45 - 180, -D + c + 32], [a + t - 45, -D + c + 32], [a + t - 45, top - 60]], BAR); for (let z = -D + 380; z < top - 100; z += 200) s += v.dot(a + 58, z, 7) + v.dot(a + t - 58, z, 7); s += barRow(v, a + t + 150, R - 60, top - 58, 200, 7);
    s += v.labels(v.X(R) + 5, [[R - 200, top - 45, '바닥판 D10@200 양방향'], [a + t - 45, -D * .3, '벽 세로 D13@200 두 겹'], [a + t - 58, -D + 580, '벽 가로 D10@200 두 겹'], [w - c, -D + c, '기초판 가로 D13@150, 아래 덮임 75~80'], [w / 2, -D + c + 15, '기초판 세로 3-D13'], [w, -D - 25, '버림 콘크리트 50, 밑에 잡석 200']], { w: 38, top: v.Y(top) - 2, bottom: v.Y(-D) + 8 }) + v.dh(0, w, -D - 130, nf(w)); }
  s += v.dv(-D, 0, -190, nf(D)) + v.dv(0, top, -190, nf(top)) + v.ln([[-330, 0], [-20, 0]], { w: LW.cut }) + v.tx(-270, 25, 'GL', { size: 2.3 }) + v.dv(top - T, top, R - 60, nf(T), { bg: true }) + title(XX + 74, YY + 124, '1. 기초 끝 배근', n); return s;
}
/** 2 모서리 철근(평면) */
function cornerBars(x0, y0, wall) {
  const n = 20, v = view(x0 + 12, y0 + 62, n), t = wall || 450, L = 1050, c = 60, e = 40 * 13; let s = v.pg([[0, 0], [t, 0], [t, L - t], [L, L - t], [L, L], [0, L]], { w: LW.cut }); s += v.brk(-20, 0, t + 20, 0) + v.brk(L, L - t - 20, L, L + 20);
  s += v.ln([[c, 20], [c, L - c], [L - 20, L - c]], BAR) + v.ln([[t - c, 20], [t - c, L - c - 25], [t - c + e * .55, L - c - 25]], BAR) + v.ln([[L - 20, L - t + c], [c + 25, L - t + c], [c + 25, L - t + c - e * .55]], BAR);
  for (const u of [150, 350]) s += v.ln([[c, u], [t - c, u]], { w: LW.main }); for (const u of [t + 160, t + 360]) if (u < L) s += v.ln([[u, L - c], [u, L - t + c]], { w: LW.main });
  s += v.labels(v.X(L) + 4, [[L * .8, L - c, '바깥 철근은 모서리를 돌아 이어지게'], [t - c, 220, '안쪽 철근은 맞은편 바깥 철근까지 넣고 꺾음'], [t - c + e * .3, L - c - 25, '겹침 약 40d. D13이면 520(대표값, 구조도 확인)']], { w: 42, top: y0 + 6, bottom: y0 + 60 }) + title(x0 + 40, y0 + 74, '2. 모서리 배근(위에서 봄)', n); return s;
}
function anchor(p, x0, y0, wood) { // 3 앵커볼트·토대
  const n = 10, v = view(x0 + 26, y0 + 34, n), w = 140; let s = v.pg([[-200, 0], [330, 0], [330, -270], [-200, -270]], { h: 'concrete', w: LW.cut });
  s += v.box(-w / 2, 0, w, 6, { fill: '#555', w: LW.thin }); if (wood) for (const z of [6, 44]) s += v.box(-w / 2, z, w, 38, { w: LW.cut }) + v.ln([[-w / 2, z], [w / 2, z + 38]], { w: LW.hair }) + v.ln([[w / 2, z], [-w / 2, z + 38]], { w: LW.hair }); else s += v.ln([[-w / 2, 66], [-w / 2, 8], [w / 2, 8], [w / 2, 66]], { w: .8 });
  const zt = wood ? 82 : 12; s += v.box(-32, zt, 64, 5, { fill: '#000' }) + v.box(-14, zt + 5, 28, 13, { fill: '#000' }) + v.ln([[0, zt + 32], [0, -180], [60, -180]], { w: 1.1 }) + v.box(-w / 2, zt, 38, 110, { w: LW.thin, dash: 'dash', fill: 'none' });
  s += v.dv(-180, 0, 110, '180 이상', { bg: true }) + v.labels(v.X(330) + 4, [[0, zt + 28, `${wood ? 'M12×300' : 'M12'} 볼트 @1,200 이하, 너트, 큰 와셔(50×50 이상)`], [w / 2, wood ? 62 : 40, wood ? '깔도리 2x6 위에 방부목 토대 2x6' : '하부 트랙(ㄷ형강)'], [w / 2, 3, '씰실러(틈막이 폼) 6'], [60, -180, '갈고리 J형. 콘크리트 붓기 전에 심는다']], { w: 40, top: y0 + 6, bottom: y0 + 62 }) + title(x0 + 34, y0 + 74, wood ? '3. 앵커볼트와 토대' : '3. 앵커볼트와 하부 트랙', n); return s;
}
const PITCH = 406; // 그림 4의 기둥 자리(보기용)
function headerJoint(x0, y0, wood) { // 4 헤더 접합 입면
  const n = 20, v = view(x0 + 12, y0 + 64, n), t = 38, hd = 286, H = 1150; let s = '';
  const st = (x, z0, z1, f) => { s += v.box(x, z0, t, z1 - z0, { fill: f || '#fff', w: LW.thin }); }; st(0, 0, H); st(PITCH, 0, H); st(PITCH + 60, 0, H, '#e8e8e4'); st(PITCH + 60 + t, 0, H - hd - 90, '#e8e8e4'); st(PITCH + 60 + 2 * t, 0, H - hd - 90, '#e8e8e4');
  s += v.box(PITCH + 60 + t, H - hd - 90, 560, hd, { fill: '#cfcfca', w: LW.main }); for (const x of [PITCH + 420]) s += v.box(x, H - 90, t, 90); s += v.box(-30, H, 1100, 38, { fill: '#eee' }) + v.box(-30, H + 38, 1100, 38, { fill: '#eee' }) + v.brk(PITCH + 660, H - hd - 130, PITCH + 660, H + 100) + v.brk(-40, 0, PITCH + 220, 0);
  for (const z of [H - 160, H - 220, H - 280, H - 340]) s += v.dot(PITCH + 60 + t / 2, z, 5);
  s += v.labels(v.X(PITCH + 660) + 4, [[PITCH + 560, H + 57, wood ? '위 깔도리 2겹. 이음은 엇갈림' : '상부 트랙'], [PITCH + 500, H - 220, wood ? '헤더. 사이에 단열재를 끼워 벽 두께에 맞춤' : 'C200 2겹 헤더'], [PITCH + 60 + t / 2, H - 340, `온높이 기둥(킹)에서 헤더 끝으로 ${wood ? '못·나사' : '나사'} 박기`], [PITCH + 60 + t * 2.5, 480, '받침 기둥(잭). 개수는 S-201']], { w: 40, top: y0 + 4, bottom: y0 + 58 }) + title(x0 + 40, y0 + 74, '4. 헤더 접합(안에서 봄)', n); return s;
}
function tie(p, x0, y0, wood) { // 5 서까래 고정
  const n = 15, v = view(x0 + 34, y0 + 48, n), k = p.house.roof.type === '평지붕' ? 0 : Math.max(.05, p.house.roof.pitch), dp = 235, q = Math.hypot(1, k), w = 140, z = x => 76 + k * (x - 25), a = -330, b = 560; let s = '';
  s += v.box(0, -420, w, 420, { w: LW.thin }) + v.box(0, 0, w, 38, { w: LW.cut }) + v.box(0, 38, w, 38, { w: LW.cut }) + v.pg([[a, z(a)], [b, z(b)], [b, z(b) + dp * q], [a, z(a) + dp * q]], { w: LW.cut }); if (k) s += v.pg([[25, 76], [w, 76], [w, z(w) + 1]], { fill: '#fff', stroke: 'none', w: 0 }) + v.ln([[25, 77], [w, 77], [w, z(w)]], { w: LW.main });
  s += v.ln([[w - 45, -110], [w - 45, 90 + k * 60]], { w: 1.1 }) + v.ln([[w - 45, 90 + k * 60], [w - 5, 210 + k * 60]], { w: 1.1 }) + [-90, -60, -30, 20, 130 + k * 60, 165 + k * 60].map(h => v.dot(w - 45 + (h > 100 ? 18 : 0), h, 5, { fill: '#fff', w: LW.main })).join('') + v.brk(b, z(b) - 30, b, z(b) + dp * q + 30) + v.brk(-30, -420, w + 30, -420);
  s += v.labels(v.X(b) + 4, [[b - 120, z(b - 120) + dp * .6, `${wood ? '서까래' : 'C형강 서까래'} @${pitchOf(p)}`], [w - 40, 120 + k * 60, '고정 철물(허리케인타이). 서까래마다 하나'], ...(k && wood ? [[60, 78, '새 부리 모양 따내기. 깊이는 서까래 높이 1/3 이하(대표값)']] : []), [w, 20, wood ? '위 깔도리 2겹' : '상부 트랙과 받침 클립'], [w, -250, '스터드. 서까래와 같은 줄에 맞춤']], { w: 40, top: y0 + 2, bottom: y0 + 66 }) + title(x0 + 40, y0 + 82, '5. 서까래와 벽 묶기', n); return s;
}
function wallSlab(x0, y0, brick, n = 20) { // RC·조적: 벽-슬래브 접합
  const v = view(x0 + 14, y0 + 40, n), t = brick ? 190 : 200, S = 210, R = 1000, c = 40; let s = v.pg([[0, 0], [R, 0], [R, -S], [t, -S], [t, -560], [0, -560]], { h: 'concrete', w: LW.cut }); if (brick) s += v.box(0, -560, t, 260, { h: 'brick', w: LW.cut }) + v.box(0, 0, t, 420, { h: 'brick', w: LW.cut }); else s += v.box(0, 0, t, 420, { h: 'concrete', w: LW.cut });
  if (!brick) s += v.ln([[c, -540], [c, 400]], BAR) + v.ln([[t - c, -540], [t - c, 400]], BAR); else for (const [x, z] of [[c, -40], [t - c, -40], [c, -260], [t - c, -260]]) s += v.dot(x, z, 9); if (brick) s += v.ln([[c - 8, -32], [t - c + 8, -32], [t - c + 8, -268], [c - 8, -268], [c - 8, -32]], { w: LW.main });
  s += v.ln([[c + 14, -520 + (brick ? 260 : 0)], [c + 14, -c], [R, -c]], BAR) + v.ln([[c + 26, -S + c], [R, -S + c]], BAR) + barRow(v, t + 120, R - 60, -c - 14, 200, 8) + barRow(v, t + 120, R - 60, -S + c + 14, 200, 8);
  s += v.brk(-30, 420, t + 30, 420) + v.brk(-30, -560, t + 30, -560) + v.brk(R, -S - 40, R, 40) + v.labels(v.X(R) + 4, [[t / 2, 300, brick ? '시멘트벽돌 1.0B' : '벽 세로 D10@200 두 겹. 바닥 위에서 겹침 이음'], [R - 150, -c, '슬래브 윗철근 D13@200. 끝을 벽 속으로 꺾어 정착'], [R - 250, -S + c, '슬래브 아랫철근 D13@200'], [t / 2, brick ? -150 : -2, brick ? '테두리보 190×300, 4-D13, 띠 D10@200' : '이어 붓는 면: 거칠게 하고 청소, 물 적심']], { w: 42, top: y0 + 6, bottom: y0 + 66 }) + v.dv(-S, 0, R - 40, '210', { bg: true }) + title(x0 + 40, y0 + 80, brick ? '3. 벽돌벽과 테두리보' : '3. 벽과 슬래브 접합', n); return s;
}
function openBars(x0, y0, brick) { // RC 개구부 보강 / 조적 인방
  const n = 40, v = view(x0 + 12, y0 + 66, n); let s = v.box(0, 0, 2200, 2300, { w: LW.thin }); const a = 600, b = 1600, z0 = 700, z1 = 1700; if (!brick) { for (let x = 100; x < 2200; x += 200) s += x > a && x < b ? v.ln([[x, 0], [x, z0 - 40]], { w: LW.hair }) + v.ln([[x, z1 + 40], [x, 2300]], { w: LW.hair }) : v.ln([[x, 0], [x, 2300]], { w: LW.hair }); for (let z = 100; z < 2300; z += 200) s += z > z0 && z < z1 ? v.ln([[0, z], [a - 40, z]], { w: LW.hair }) + v.ln([[b + 40, z], [2200, z]], { w: LW.hair }) : v.ln([[0, z], [2200, z]], { w: LW.hair }); } else s += v.box(0, 0, 2200, 2300, { h: 'brick', gap: 2.2, w: LW.thin });
  s += v.box(a, z0, b - a, z1 - z0, { w: LW.cut }); if (!brick) { for (const x of [a - 60, a - 110, b + 60, b + 110]) s += v.ln([[x, 60], [x, 2240]], BAR); for (const z of [z0 - 60, z0 - 110, z1 + 60, z1 + 110]) s += v.ln([[60, z], [2140, z]], BAR); for (const [x, z, k] of [[a - 70, z1 + 70, 1], [b + 70, z1 + 70, -1], [a - 70, z0 - 70, -1], [b + 70, z0 - 70, 1]]) s += v.ln([[x - 280, z - 280 * k], [x + 280, z + 280 * k]], BAR); } else s += v.box(a - 200, z1, b - a + 400, 190, { h: 'concrete', w: LW.cut }) + v.dh(a - 200, a, z1 + 290, '200', { bg: true });
  s += v.labels(v.X(2200) + 4, brick ? [[b + 100, z1 + 95, '인방 190×190, 4-D13. 양쪽 200 이상 걸침'], [b + 200, z0 + 300, '창 옆 벽은 600 이상 남긴다(대표값, 확인 필요)']] : [[b + 60, 2000, '세로 보강 2-D16'], [2000, z1 + 60, '가로 보강 2-D16'], [b + 230, z0 + 90, '모서리 45° 1-D16. 금 가는 것을 막음'], [2100, 300, '벽 철근 D10@200 두 겹']], { w: 40, top: y0 + 6, bottom: y0 + 64 }) + title(x0 + 40, y0 + 78, brick ? '4. 문·창 위 인방' : '4. 문·창 둘레 보강', n); return s;
}
const lapTable = (x, y) => text(x, y - 3, '철근 길잡이(대표값, 구조도 우선)', { size: 3, bold: true, anchor: 'start' }) + table(x, y, [{ w: 18, label: '철근', align: 'middle' }, { w: 24, label: '무게 kg/m', align: 'middle' }, { w: 30, label: '겹침 이음 40d', align: 'middle' }, { w: 34, label: '90° 갈고리 끝 12d', align: 'middle' }], [['D10', '0.560', '400', '120'], ['D13', '0.995', '520', '160'], ['D16', '1.56', '640', '190']], { size: 2.2 }).svg;

export function detailSheet(project) {
  const sys = sysOf(project), fr = isFrame(sys), wood = sys === '목구조', brick = sys === '조적', A = XX + 168, B = XX + 4; let s = edge(project) + cornerBars(A, YY + 4, /매트|온통/.test(project.house.foundation.type) ? 450 : 300);
  if (fr) s += anchor(project, A, YY + 90, wood) + headerJoint(B, YY + 146, wood) + tie(project, A, YY + 176, wood) + lapTable(B, YY + 240);
  else s += wallSlab(A, YY + 90, brick) + openBars(B, YY + 146, brick) + lapTable(A, YY + 200);
  return [sheet({ id: 'S-301', no: 'S-301', title: fr ? '배근·접합 상세도' : '배근 상세도', scale: '각 그림 참조', project, body: s, notes: ['구조계산이 아닌 대표값. 구조기술사의 구조도와 계산서가 먼저다.', 'D13@200 = 지름 13mm 철근을 200mm마다 하나. 40d = 철근 지름의 40배.', '덮임(피복)은 콘크리트가 철근을 감싸는 두께. 얇으면 녹슬어 터진다. 흙에 닿는 면은 두껍게. 구조기준(KDS 14 20 50) 원문은 확인 못한 값.', '겹침 이음은 한 줄에 몰지 않고 엇갈리게. 이음 길이는 콘크리트 강도와 위치에 따라 달라짐.', '철근 표면의 흙·기름은 닦는다. 얇은 붉은 녹은 괜찮고, 들뜬 녹은 솔로 턴다.', '진동기는 500 간격으로 수직으로 넣고 천천히 뺀다. 철근에 대지 않는다.', ...(wood ? ['못은 구조용(8d·16d)과 철물 전용 못. 석고보드 나사로 구조재를 묶지 않는다.'] : []), '콘크리트 뒤 7일 이상 젖은 채로 굳힌다. 겨울(하루 평균 4℃ 이하)은 한중 콘크리트 보온 대책(대표값).', '붓기 전 검측 사진: 간격자, 덮임, 이음 길이, 앵커, 슬리브.'] })];
}
