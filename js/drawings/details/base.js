// 상세 1: 기초-벽 접합(D-101), 벽 층(D-102)
import * as F from '../frame.js';
import { view, layers, wallU, sysOf, isFrame, floorStack, stackT, drawStack, title, keyBox, nf, nt, REF } from './common.js';
import { studPlan } from '../schedules.js';
const { LW, AREA } = F, B = AREA.y + AREA.h;

/** 외벽 세로 단면을 z1~z2 에 그린다. skip(층)→true면 안 그림, from(층)→시작 z */
export function wallCut(v, L, z1, z2, from) {
  return L.map(l => { const a = from ? from(l) : z1; if (a == null) return ''; if (l.t < 5) return v.ln([[l.x0, a], [l.x0, z2]], { w: LW.main, dash: 'dash' }); return v.box(l.x0, a, l.t, z2 - a, { h: l.h, w: l.struct ? LW.cut : LW.thin }); }).join('');
}
const bars = (v, x1, x2, z, step, r = 6.5) => { let s = v.ln([[x1, z], [x2, z]], { w: 0.4 }); for (let x = x1 + 60; x < x2; x += step) s += v.dot(x, z + r * 1.6, r); return s; };

export function footing(p, d) {
  const sys = sysOf(p), fr = isFrame(sys), wood = sys === '목구조', brick = sys === '조적', f = p.house.foundation, L = layers(sys, true, p.site.climate), S = L.find(l => l.struct), st = floorStack(sys, true, p.house.finishes.floor);
  const FL = f.height, ST = FL - stackT(st), D = Math.max(f.depth, 300), T = f.thick || 300, strip = !/매트|온통/.test(f.type), bx = brick ? L[0].x0 : 0, wi = brick ? S.x1 : Math.max(200, S.x1), fw = Math.max(600, wi - bx + 300), fc = (bx + wi) / 2, top = FL + 720, left = -780, right = 1250;
  const n = [10, 15, 20, 25].find(n => (top + D + 370) / n < 236 && (right - left) / n < 205) || 30, v = view(AREA.x + 4 - left / n + 2, B - 18 - (D + 370) / n, n), out = L[0].x0, ins = 100, ei = L.find(l => /외단열|단열재/.test(l.name)), eT = Math.min(ei?.t || 50, brick ? 100 : 200), side = (brick ? out : 0) - eT, dr = Math.min(out, side - 12); let s = '';
  // 흙
  s += F.hatch(v.P([[left, -10], [dr - 320, -10], [dr - 320, -60], [left, -60]]), 'earth') + v.ln([[left, 20], [dr, 0]], { w: LW.cut });
  s += v.box(dr - 300, -260, 290, 252, { h: 'gravel', w: LW.hair }) + v.dot(dr - 160, -190, 50, { fill: '#fff', w: LW.main }) + v.dot(dr - 160, -190, 40, { fill: '#fff', w: LW.hair });
  // 기초
  const inB = Math.max(S.x1, 200) + 150, slabT = strip ? 150 : T;
  if (strip) {
    const w = fw, c = fc; s += v.box(c - w / 2 - 100, -D - 250, w + 200, 200, { h: 'gravel', w: LW.thin }) + v.box(c - w / 2 - 100, -D - 50, w + 200, 50, { w: LW.thin });
    s += v.box(wi, ST - slabT - 50 - ins - 200, right - wi, 200, { h: 'gravel', w: LW.thin }) + v.box(wi, ST - slabT - ins - 50, right - wi, 50, { w: LW.thin }) + v.box(wi, ST - slabT - ins, right - wi, ins, { h: 'insul', w: LW.thin, gap: 4 });
    s += v.pg([[bx, ST], [right, ST], [right, ST - slabT], [wi, ST - slabT], [wi, -D + 250], [c + w / 2, -D + 250], [c + w / 2, -D], [c - w / 2, -D], [c - w / 2, -D + 250], [bx, -D + 250]], { h: 'concrete', w: LW.cut });
    s += bars(v, c - w / 2 + 75, c + w / 2 - 75, -D + 85, 150) + v.ln([[bx + 45, -D + 80], [bx + 45, ST - 45], [right, ST - 45]], { w: 0.4 }) + v.ln([[wi - 45, -D + 80], [wi - 45, ST - 45]], { w: 0.4 });
  } else {
    const e = bx + 450;
    s += v.box(bx - 100, -D - 250, e + 200 - bx, 200, { h: 'gravel', w: LW.thin }) + v.box(bx - 100, -D - 50, e + 200 - bx, 50, { w: LW.thin });
    const zb = ST - T; s += v.pg([[e, zb], [right, zb], [right, zb - ins], [e + ins, zb - ins], [e + ins, -D], [e, -D]], { w: LW.thin }) + v.box(e + ins, zb - ins, right - e - ins, ins, { h: 'insul', gap: 4, w: LW.thin }) + v.box(e, -D, ins, D + zb, { h: 'insul', gap: 4, w: LW.thin });
    s += v.box(e + ins, zb - ins - 50, right - e - ins, 50, { w: LW.thin }) + v.box(e + ins, zb - ins - 250, right - e - ins, 200, { h: 'gravel', w: LW.thin });
    s += v.pg([[bx, ST], [right, ST], [right, zb], [e, zb], [e, -D], [bx, -D]], { h: 'concrete', w: LW.cut });
    s += bars(v, bx + 45, right, ST - 55, 200) + bars(v, e - 100, right, zb + 45, 200) + v.ln([[bx + 45, ST - 55], [bx + 45, -D + 80], [e - 50, -D + 80], [e - 50, ST - 60]], { w: 0.4 });
    for (const x of [bx + 65, (bx + e) / 2, e - 70]) s += v.dot(x, -D + 100, 8);
  }
  s += v.ln([[S.x1 + 2, ST - 2], [right, ST - 2]], { w: LW.main, dash: 'dash' });
  if (brick) s += v.ln([[bx, ST + 1], [S.x0, ST + 1], [S.x0, ST + 190]], { w: LW.cut });
  s += F.hatch(v.P([[strip ? S.x1 + 320 : 560, ST - slabT - 360], [right, ST - slabT - 360], [right, ST - slabT - 420], [strip ? S.x1 + 320 : 560, ST - slabT - 420]]), 'earth');
  // 기초 옆 단열: 외벽 단열재와 같은 줄
  const bot = Math.max(-D + (strip ? 250 : 0), -600), capZ = wood || fr ? ST - 5 : ST; s += v.box(side, bot, eT, capZ - bot, { h: 'insul', w: LW.thin }) + v.box(side - 12, -80, 12, capZ + 80, { w: LW.thin });
  // 벽
  const zS = fr ? ST + 6 : ST;
  s += wallCut(v, L, ST, top, l => l.struct ? (fr ? zS + 76 : ST) : /석고보드|미장/.test(l.name) ? ST + 10 : /OSB/.test(l.name) ? ST + 6 : /외장|통기/.test(l.name) ? ST - (brick ? 0 : 30) : ST + (brick ? 0 : 2));
  if (fr) {
    if (wood) { for (const z of [zS, zS + 38]) s += v.box(S.x0, z, S.t, 38, { w: LW.cut }) + v.ln([[S.x0, z], [S.x1, z + 38]], { w: LW.hair }) + v.ln([[S.x1, z], [S.x0, z + 38]], { w: LW.hair }); }
    else s += v.box(S.x0, zS, S.t, 76, { w: LW.hair }) + v.ln([[S.x0 + 1, zS + 60], [S.x0 + 1, zS + 2], [S.x1 - 1, zS + 2], [S.x1 - 1, zS + 60]], { w: 0.7 });
    s += v.ln([[S.x0, ST + 3], [S.x1, ST + 3]], { w: 0.8 });
    const cx = (S.x0 + S.x1) / 2; s += v.ln([[cx, zS + 105], [cx, ST - 200], [cx + 45, ST - 200]], { w: 0.9 }) + v.box(cx - 28, zS + (wood ? 76 : 4), 56, 6, { fill: '#000', w: LW.thin }) + v.box(cx - 13, zS + (wood ? 82 : 10), 26, 14, { fill: '#000', w: LW.thin });
    s += v.ln([[S.x0 - 14, ST + 170], [S.x0 - 14, ST - 8], [side - 26, ST - 24], [side - 26, ST - 40]], { w: 0.55 }); // 밑단 후레싱
  } else if (!brick) s += v.ln([[60, ST - 380], [60, ST + 480]], { w: 0.4 }) + v.ln([[140, ST - 380], [140, ST + 480]], { w: 0.4 });
  s += v.brk(out - 20, top, L[L.length - 1].x1 + 20, top);
  const x0 = L[L.length - 1].x1, ds = drawStack(v, st, x0 + 10, right, FL, { first: 130 }); s += ds.svg + v.box(x0, ST, 10, FL - ST, { w: LW.hair, h: 'insul' }) + v.box(x0, FL + 1, 10, 80, { w: LW.thin }) + v.brk(right, FL + 20, right, ST - slabT - 100);
  const gx = Math.min(left + 260, dr - 350); // 치수
  s += v.dv(0, FL, gx, nf(FL)) + v.dv(-D, 0, gx, nf(D)) + F.level(v.X(left + 60), v.Y(0) - 0.3, 'GL ±0') + F.level(v.X(right - 330), v.Y(FL), `1층 바닥 FL +${nf(FL)}`);
  s += v.dv(ST - slabT, ST, right - 90, nf(slabT), { bg: true }) + v.dh(out, L[L.length - 1].x1, top + 45, nf(L.reduce((a, l) => a + l.t, 0)));
  s += strip ? v.dh(fc - fw / 2, fc + fw / 2, -D - 300, nf(fw)) : v.dh(bx, bx + 450, -D - 300, '450');
  const col = v.X(right) + 5, wL = 335 - col - 6, G = (l, z) => [(l.x0 + l.x1) / 2, z, nt(l)];
  const lab = [...[...L].reverse().filter(l => l.t >= 5 && !/공기층/.test(l.name)).map((l, i, a) => G(l, top - 40 - (a.length - 1 - i) * 42)),
    [x0 + 330, ds.mid[0], `${st[0].n} ${st[0].t}`], [x0 + 420, ds.mid[1], `${st[1].n} ${st[1].t}`], [x0 + 510, ds.mid[2], `${st[2].n} ${st[2].t}. 벽 쪽은 측면 완충재 10`], [x0 + 600, ST - 2, 'PE 필름 0.2mm 2겹 또는 방습 도막, 이음 150 겹침'],
    [x0 + 690, ST - slabT / 2, `${strip ? '바닥 슬래브' : f.type} 콘크리트 ${slabT}, 24MPa 이상(확인 필요)`], [x0 + 560, ST - slabT + 45, `철근 ${strip ? 'D10@200 가로세로 한 겹' : 'D13@200 위아래 두 겹'}(대표값, 구조도 S-301 우선)`], [right - 180, ST - slabT - 50, 'XPS 100 (바닥 밑 단열)'], [right - 130, ST - slabT - 130, '버림 콘크리트 50, 위에 PE 필름'], [right - 90, ST - slabT - 250, '잡석 다짐 200']];
  s += v.labels(col, lab, { w: wL, top: AREA.y + 6, bottom: 190 });
  s += v.labels(v.X(dr) - 5, [...(fr ? [[(S.x0 + S.x1) / 2 - 20, zS + 85, wood ? '앵커볼트 M12×300, 간격 1,200 이하, 묻힘 180 이상, 모서리·이음에서 300 안쪽(대표값, 구조도 우선)' : '앵커볼트 M12, 간격 1,200 이하+홀드다운 철물(구조도 우선)'], [S.x0 + 25, zS + 15, wood ? '방부목 토대 2×6, 아래 씰실러(토대 패킹) 6' : '하부 트랙(ㄷ형강), 아래 기밀 패킹 6'],
    [side - 20, ST - 24, '밑단 후레싱+벌레망. 물은 밖으로, 공기는 안으로']] : brick ? [[(bx + S.x0) / 2, ST + 60, '벽돌 밑 물받이 방수+물구멍 @800']] : []), [side - 6, capZ - 60, '기초 옆 단열+보호 미장(메시)']], { left: true, w: Math.min(50, v.X(dr) - 10 - AREA.x), bottom: v.Y(FL) - 4 });
  s += keyBox(col + 2, 196, 335 - col - 3, '하자 막는 핵심', ['바깥 땅은 1층 바닥보다 확실히 낮게. 외장 끝은 땅에서 200 이상 띄운다', '집 바깥 2m는 물매 1/50로 물을 밀어낸다', `기초 바닥은 겨울에 어는 깊이(동결심도)보다 깊게. 지금 ${nf(D)}. 지역 값은 건축사·지자체 확인`, fr ? '토대는 콘크리트에 바로 닿지 않게 패킹을 깐다. 안 깔면 썩는다' : '벽과 기초가 만나는 이음새(콜드조인트)에 지수재와 바깥 방수를 넣는다', '붓기 전 배관 구멍, 철근 받침, 앵커 위치를 사진으로 남긴다'], 2.35);
  s += title(v.X(0) + 20, B - 6, `기초-벽 접합 (${f.type})`, n);
  s += F.text(v.X(dr - 160), v.Y(-300) + 3, '유공관 φ100+쇄석', { size: 2.1 });
  return F.sheet({ id: 'D-101', no: 'D-101', title: '기초-벽 접합 상세', scale: '1:' + n, project: p, body: s, notes: ['철근 지름·간격, 콘크리트 강도, 앵커는 구조기술사나 건축사의 구조도가 우선이다.', '철근 덮임(콘크리트가 철근을 덮는 두께): 흙에 닿는 면 40 이상, 흙에 바로 붓는 면 75 이상이 보통이다. 구조기준 원문 확인 필요.', '동결심도는 지역마다 다르다. 땅 지지력은 지내력 시험이나 지반조사로 확인한다.', '바닥 밑으로 지나는 하수관은 물매 1/50~1/100, 기초를 뚫는 곳은 슬리브를 넣는다.', '지붕 홈통 물은 유공관이 아니라 따로 우수관으로 보낸다.', '흰개미 걱정이 있는 곳은 토대 둘레 방의(개미막이) 처리를 추가한다.', '열저항은 에너지 화면에서 지역 기준과 맞는지 확인한다.', REF] });
}

export function wall(p) {
  const sys = sysOf(p), fr = isFrame(sys), n = 5, uE = wallU(sys, true, p.site.climate), EL = uE.rows, IL = wallU(sys, false).rows; let s = '';
  const plan = (L, x, y, len, ext) => { // 수평 단면. 바깥이 위
    const v = view(x, y, n), T = L[L.length - 1].x1, x0 = L[0].x0, z = a => -(a - x0); let g = '';
    L.forEach(l => { g += l.t < 5 ? v.ln([[0, z(l.x0)], [len, z(l.x0)]], { w: LW.cut, dash: 'dash' }) : v.box(0, z(l.x1), len, l.t, { h: l.h, w: l.struct ? LW.cut : LW.thin }); });
    const S = L.find(l => l.struct), str = /통기/.test(L[1]?.name) ? L[1] : null, sx = [60, 466];
    if (fr) sx.forEach(a => { g += studPlan(v, a, z(S.x1), S.t, sys); if (str) g += v.box(a, z(str.x1), 38, str.t, { h: 'wood', w: LW.thin }); });
    if (/석고보드 2겹/.test(L[L.length - 1].name)) g += v.ln([[0, z(T - 9.5)], [len, z(T - 9.5)]], { w: LW.hair });
    if (!ext && fr) g += v.ln([[0, z(x0 + 9.5)], [len, z(x0 + 9.5)]], { w: LW.hair });
    if (S.h === 'concrete') for (const a of [40, S.t - 40]) { g += v.ln([[0, z(S.x0 + a)], [len, z(S.x0 + a)]], { w: 0.4 }); for (let q = 80; q < len; q += 200) g += v.dot(q, z(S.x0 + a) + (a > 60 ? -10 : 10) * -1, 5); }
    g += v.brk(0, z(T) - 15, 0, 15) + v.brk(len, z(T) - 15, len, 15);
    if (fr) g += v.dh(79, 485, 55, '406 (스터드 간격)', { from: 0 });
    let c = [0]; L.forEach(l => { if (l.t >= 9) c.push(-(l.x1 - x0)); }); c = [...new Set(c)];
    g += F.dimChain('v', c.map(q => v.Y(q)), v.X(-45), c.slice(0, -1).map((q, i) => nf(q - c[i + 1])), { size: 2 }) + v.dv(z(T), 0, -95, nf(T - x0));
    const N = L.length; g += v.labels(v.X(len) + 9, L.map((l, i) => [len - 25 - (N - i) * 9, l.t < 5 ? z(l.x0) : z((l.x0 + l.x1) / 2), `${nt(l)}${NOTE(l.name)}`]), { w: 74, top: v.Y(0) - 12, bottom: v.Y(z(T)) + 24, size: 2.3 });
    return g;
  };
  const xE = AREA.x + 26, T = EL[EL.length - 1].x1 - EL[0].x0, yE = AREA.y + 24, TI = IL.reduce((a, l) => a + l.t, 0);
  s += plan(EL, xE, yE, 660, true) + F.text(xE + 66, yE - 15, '바깥', { size: 2.6, bold: true }) + F.text(xE + 66, yE + T / n + 6, '실내', { size: 2.6, bold: true }) + title(xE + 66, yE + T / n + 16, '바깥벽 수평 단면', n);
  const yI = yE + T / n + 58; s += plan(IL, xE, yI, 660, false) + title(xE + 66, yI + TI / n + 14, '안벽 수평 단면', n);
  const tx = AREA.x + 236, tw = [{ w: 54, label: '바깥벽 층' }, { w: 13, label: 'mm', align: 'end' }, { w: 17, label: '열저항', align: 'end' }];
  const tb = F.table(tx, AREA.y + 4, tw, [...EL.map(l => [l.name, l.t, l.R == null ? '제외' : l.R ? l.R.toFixed(2) : '-']), ['표면(안+밖)', '', (uE.Rsi + uE.Rso).toFixed(3)], ['합계 → 열관류율 ' + uE.U.toFixed(3) + ' W/㎡K', T, uE.R.toFixed(2)]], { size: 2.3 }); s += tb.svg;
  const keys = fr ? ['투습방수지(물은 막고 습기는 내보내는 천)는 아래에서 위로. 위 장이 아래 장을 덮고 가로 100, 세로 150 이상 겹친다', '스터드 간격 406에 맞춰 창을 앉히면 나무가 덜 든다', '외장 뒤 통기층 19는 위아래가 뚫려야 한다. 막히면 벽이 안 마른다', '글라스울은 눌러 넣지 않는다. 틈 10mm도 결로가 된다', '겨울 습기는 안에서 밖으로 간다. 콘센트·배관 둘레를 기밀 테이프로 막는다', '단열을 덮기 전 전기·배관·단열 사진을 벽마다 찍는다']
    : ['단열재 이음은 엇갈리게 두 겹, 틈은 우레탄폼으로 메운다', '단열재와 구조체 사이가 뜨면 찬 공기가 돈다. 접착제는 둘레를 닫아서 바른다', '바깥 단열이 끊기는 곳(발코니·파라펫)이 결로 자리다. 끊지 말고 감싼다', '콘센트 상자는 되도록 안벽에. 바깥벽이면 뒤 단열을 지킨다', sys === '조적' ? '벽돌 밑줄에 물구멍 @800, 연결 철물은 녹 안 스는 것으로' : '거푸집 고정 구멍(콘구멍)은 모르타르로 채우고 방수한다'];
  s += keyBox(tx, AREA.y + 4 + tb.h + 6, 84, '하자 막는 핵심', keys, 2.4);
  // 모서리
  if (fr) { const v = view(AREA.x + 20, B - 62, 10), S = EL.find(l => l.struct), o = S.x0 - EL[0].x0; let g = '';
    const out = EL[0].x0, H = 600; const LP = [...EL].filter(l => l.t >= 5); // ㄱ자: 바깥 모서리 = 왼쪽 위
    LP.forEach(l => { const a = l.x0 - out, b = l.x1 - out; g += v.pg([[a, -H], [a, -a], [H + 300, -a], [H + 300, -b], [b, -b], [b, -H]], { w: l.struct ? LW.cut : LW.thin }); if (l.h) g += F.hatch({ x: v.X(a), y: v.Y(-b), w: (b - a) / 10, h: (H - b) / 10 }, l.h) + F.hatch({ x: v.X(a), y: v.Y(-a), w: (H + 300 - a) / 10, h: (b - a) / 10 }, l.h); });
    const q = o, t = S.t; [[q, 38, 'h'], [q + t - 38, 38, 'h'], [q + 460, 38, 'h']].forEach(([a, w]) => { g += v.box(a, -q - t, w, t, { w: LW.cut }) + v.ln([[a, -q - t], [a + w, -q]], { w: LW.hair }); });
    g += v.box(q + 38, -q - t, t - 76, 38, { w: LW.cut }) + v.box(q, -q - t - 38, t, 38, { w: LW.cut }) + v.ln([[q, -q - t - 38], [q + t, -q - t]], { w: LW.hair });
    s += g + v.labels(v.X(H + 300) + 5, [[q + 19, -q - 45, '모서리 스터드 3~4개. 안쪽 빈칸에 단열재 먼저 채우기'], [q + t - 19, -q - 90, '세 번째 스터드는 석고보드 붙일 자리'], [q + 300, 5 - q, 'OSB가 모서리를 넘겨 두 벽을 묶는다. 못 가장자리 @150, 중간 @300(대표값)']], { w: 70, top: v.Y(20), bottom: B - 16 }) + v.brk(-15, -H, T + 15, -H) + v.brk(H + 300, 15, H + 300, -T - 15) + title(AREA.x + 72, B - 4, '바깥 모서리', 10); }
  return F.sheet({ id: 'D-102', no: 'D-102', title: '벽 층 구성 상세', scale: fr ? '1:5, 1:10' : '1:5', project: p, body: s, notes: ['바깥에서 안쪽 순서로 읽는다. 층 순서를 바꾸면 결로가 생긴다.', '열저항 단위는 ㎡K/W, 클수록 따뜻하다. 표면 열저항은 기준값이고 원문 확인 필요.', '지역별 열관류율 한도와 비교는 에너지 화면을 본다.', '무거운 것(세면대, 벽걸이 TV, 상부장)이 걸릴 벽은 합판 12mm 보강을 먼저 넣는다.', '못·나사 규격과 간격은 구조도의 전단벽(옆으로 흔들릴 때 버티는 벽) 표가 우선이다.', '목재 함수율 19% 이하를 확인하고 비 맞은 단열재는 버린다.'.replace('목재', fr && sys === '목구조' ? '목재' : '자재 보관은 비를 피하고, 목재'), REF] });
}
const NOTE = n => /통기층/.test(n) ? ' (세로 쫄대 @406)' : /투습/.test(n) ? ' (이음 테이프)' : /OSB/.test(n) ? ' (이음 3mm 띄움)' : /2겹/.test(n) ? ' (9.5+9.5, 이음 엇갈림)' : /공기층/.test(n) ? ' (연결 철물, 모르타르 떨어짐 금지)' : '';
