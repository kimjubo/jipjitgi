// 주단면상세 1:20 — 기초에서 지붕까지 외벽 한 줄을 이어서. 길면 가운데를 끊어 그린다.
import { LW, AREA, sheet, line, text, hatch, level, scaleBar, table } from '../frame.js';
import { view, drawStack, stackT, title, nf, nt } from '../details/common.js';
import { ROOF_FIN } from '../elevations.js';

// 외벽 층 이름 → 쉬운 설명
const ROLE = [
  [/외장|치장/, '비·햇빛을 처음 맞는 겉옷. 완전 방수가 아니라서 뒤에 물길이 꼭 있어야 한다.'],
  [/통기|공기층/, '스며든 물이 흘러내리고 마르는 길. 위아래 구멍을 막으면 벽 속이 썩는다.'],
  [/투습/, '물은 막고 김은 내보내는 막. 위 장이 아래 장을 덮고, 창 둘레는 테이프로 잇는다.'],
  [/EPS|외단열/, '뼈대까지 감싸는 바깥 이불. 판 사이 틈은 폼으로 채운다.'],
  [/비드법|단열재/, '벽 전체를 감싸는 이불. 판을 빈틈없이 붙이고 이음은 어긋나게.'],
  [/OSB|합판/, '벽이 옆으로 눕지 않게 잡는 판. 판 사이 3 띄우고 못 간격은 구조도대로.'],
  [/스터드/, '집 무게를 받는 뼈대. 사이 단열재는 누르지 말고 딱 맞게 채운다.'],
  [/철근콘크리트/, '무게와 지진을 버티는 뼈대. 관통 구멍은 타설 전에 슬리브로 넣는다.'],
  [/시멘트벽돌/, '무게를 받는 벽. 벽돌은 물 축여 쌓고, 겉 벽돌과 철물로 잇는다.'],
  [/석고보드|미장/, '불을 늦추고 칠·벽지를 받는 면. 석고보드 두 장이면 이음을 엇갈린다. 욕실은 방수 석고.']
];
export function wallSheet(project, d, B, no) {
  const H = project.house, fin = H.finishes, r = d.mainRoof, flat = r.type === '평지붕', top = d.floors[d.floors.length - 1], wood = B.sys === '목구조', L = B.L, S = B.S, out = L[0].x0, inn = L[L.length - 1].x1, xc = out + B.T / 2, FL = d.floors[0].z0, R = 1200, brick = B.sys === '조적';
  const pit = flat ? 0 : r.pitch, over = r.overhang, rt = x => r.z0 + pit * (x - xc), sl = Math.hypot(1, pit), th = B.deckT * sl, sh = B.rafter * sl, un = x => rt(x) - th, eave = xc - over, zTop = flat ? r.z0 + 750 : rt(R) + 120;
  // 조각: [아래 z, 위 z]. 층이 여럿이면 층 사이 바닥도 넣는다
  const cz = top.z0 + top.ceiling, parts = [[-B.depth - 270, FL + 650], ...d.floors.slice(1).map(f => [f.z0 - 520, f.z0 + 350]), [cz - 420, zTop]], sum = parts.reduce((a, p) => a + p[1] - p[0], 0), gap = 9;
  const n = [20, 25, 30, 40, 50].find(n => sum / n + gap * (parts.length - 1) <= AREA.h - 26) || 60, ox = AREA.x + 98, width = Math.min(-700, eave - 120); let y = AREA.y + AREA.h - 20, s = ''; const vs = parts.map(([a, b]) => { const v = view(ox, y + a / n, n); y -= (b - a) / n + gap; return v; });
  const wall = (v, z1, z2, from = () => 0) => L.map(l => { const a = z1 + from(l), t0 = typeof z2 === 'function' ? z2(l.x0) : z2, t1 = typeof z2 === 'function' ? z2(l.x1) : z2; return l.t < 5 ? v.ln([[l.x0, a], [l.x0, t0]], { w: LW.main, dash: 'dash' }) : v.pg([[l.x0, a], [l.x1, a], [l.x1, t1], [l.x0, t0]], { w: l.struct ? LW.cut : LW.thin }) + (l.h ? hatch({ x: v.X(l.x0), y: v.Y(Math.min(t0, t1)), w: l.t / n, h: (Math.min(t0, t1) - a) / n }, l.h, { gap: l.h === 'concrete' ? 2.6 : undefined }) : ''); }).join('');
  const plate = (v, z, h = 38) => v.box(S.x0, z, S.t, h, { w: LW.cut }) + (wood ? v.ln([[S.x0, z], [S.x1, z + h]], { w: LW.hair }) : ''), right = R, colR = ox + R / n + 6, colL = ox + width / n - 6;
  /* 1. 기초 */
  { const v = vs[0], z1 = parts[0][1], bx = brick ? out : 0, zb = B.ST - B.slabT, D = B.depth, e = bx + 450, con = { h: 'concrete', gap: 2.6, w: LW.cut };
    s += v.ln([[width, 0], [out - 5, 0]], { w: 0.7 }) + hatch(v.P([[width, 0], [out - 20, 0], [out - 20, -90], [width, -90]]), 'earth');
    if (B.strip) { const wi = brick ? S.x1 : Math.max(200, S.x1), c = (bx + wi) / 2, hf = Math.max(300, (wi - bx) / 2 + 150); s += v.box(c - hf - 100, -D - 250, 2 * hf + 200, 200, { h: 'gravel', w: LW.thin }) + v.box(c - hf - 100, -D - 50, 2 * hf + 200, 50, { w: LW.thin }) + v.box(wi, zb - 350, right - wi, 200, { h: 'gravel', w: LW.thin }) + v.box(wi, zb - 150, right - wi, 50, { w: LW.thin }) + v.box(wi, zb - 100, right - wi, 100, { h: 'insul', w: LW.thin, gap: 4 });
      s += v.pg([[bx, B.ST], [right, B.ST], [right, zb], [wi, zb], [wi, -D + 250], [c + hf, -D + 250], [c + hf, -D], [c - hf, -D], [c - hf, -D + 250], [bx, -D + 250]], con);
    } else { s += v.box(bx - 100, -D - 250, 650, 200, { h: 'gravel', w: LW.thin }) + v.box(bx - 100, -D - 50, 650, 50, { w: LW.thin }) + v.box(e, zb - 350, right - e, 200, { h: 'gravel', w: LW.thin }) + v.box(e, zb - 150, right - e, 50, { w: LW.thin }) + v.box(e, zb - 100, right - e, 100, { h: 'insul', w: LW.thin, gap: 4 });
      s += v.pg([[bx, B.ST], [right, B.ST], [right, zb], [e, zb], [e, -D], [bx, -D]], con); }
    const eT = Math.min(L.find(l => /외단열|단열재/.test(l.name))?.t || 50, brick ? 100 : 200), eB = Math.max(-D + (B.strip ? 250 : 0), -600), sx = (brick ? out : 0) - eT; s += v.box(sx, eB, eT, B.ST - eB - 5, /* D-101과 같은 두께·깊이 */ { h: 'insul', w: LW.thin }) + v.box(sx - 10, -60, 10, B.ST + 55, { w: LW.hair });
    s += wall(v, B.ST, z1, l => l.struct && B.frame ? 76 : /석고|미장/.test(l.name) ? 10 : 0); if (B.frame) s += plate(v, B.ST) + plate(v, B.ST + 38) + v.ln([[70, B.ST + 100], [70, B.ST - 200], [115, B.ST - 200]], { w: 0.8 });
    const ds = drawStack(v, B.st0, inn + 10, right, FL); s += ds.svg + v.box(inn, FL, 10, 80, { w: LW.thin }) + v.brk(right, FL + 40, right, zb - 380) + v.brk(out - 15, z1, inn + 15, z1);
    s += v.dv(0, FL, width + 160, nf(FL)) + v.dv(-D, 0, width + 160, nf(D)) + level(v.X(right - 480), v.Y(FL), `1층 바닥 +${nf(FL)}`) + level(v.X(width + 230), v.Y(0), 'G.L ±0');
    s += v.labels(colR, [[inn + 300, ds.mid[0], `${B.st0[0].n} ${B.st0[0].t}`], [inn + 400, ds.mid[1], `${B.st0[1].n} ${B.st0[1].t}, 온수관 @200`], [inn + 500, ds.mid[2], `${B.st0[2].n} ${B.st0[2].t}`], [inn + 560, B.ST - 2, '방습 PE 필름 0.2 두 겹'], [inn + 620, B.ST - B.slabT / 2, `${H.foundation.type} 콘크리트 ${B.slabT}, 철근은 구조도`], [inn + 700, zb - 50, 'XPS 단열재 100'], [inn + 760, zb - 130, '버림 콘크리트 50'], [inn + 820, zb - 250, '잡석 다짐 200']], { w: 48, top: v.Y(FL) - 6, bottom: AREA.y + AREA.h - 6 });
    s += v.labels(colL, [...(B.frame ? [[70, B.ST + 40, wood ? '방부목 토대 2×6+씰실러, 앵커볼트 M12×300 @1,200' : '하부 트랙+기밀 패킹, 앵커볼트 M12 @1,200']] : [[S.x0 + 30, B.ST + 20, brick ? '벽돌 첫 단 밑 방수' : '기초-벽 이음 지수재']]), [sx + eT / 2, -250, `기초 옆 압출법 단열재 ${eT}+보호 미장`], [bx + 60, -D + 200, `동결선 벽. 어는 깊이보다 깊게(입력값 ${nf(D)}, 지역값 확인 필요)`]], { left: true, w: colL - AREA.x - 5, top: v.Y(z1 - 90) + 9 + L.length * 3.5, bottom: AREA.y + AREA.h - 24 }); }
  /* 2. 층 사이 */
  d.floors.slice(1).forEach((f, i) => { const v = vs[i + 1], [z1, z2] = parts[i + 1], zs = f.z0 - stackT(B.st1), zj = zs - B.joist, cz = d.floors[i].z0 + d.floors[i].ceiling, x1 = inn;
    s += wall(v, z1, z2); s += B.frame ? v.box(S.x0, zj, S.t, B.joist, { w: LW.thin }) + v.box(S.x0, zj, 38, B.joist, { h: 'wood', w: LW.cut }) + plate(v, zj - 38) + plate(v, zj - 76) + v.box(S.x0 + 38, zj, right - S.x0 - 38, B.joist, { h: null, w: LW.cut }) + plate(v, zs + 18) : v.box(S.x0, zs - B.joist, right - S.x0, B.joist, { h: 'concrete', gap: 2.6, w: LW.cut });
    if (B.frame) s += v.box(inn + 60, zj + 20, right - inn - 80, 100, { h: 'insul', w: LW.hair, gap: 4 }); const ds = drawStack(v, B.st1, x1 + 10, right, f.z0); s += ds.svg + v.box(x1, cz, right - x1, 19, { w: LW.main, fill: '#e4e4e4' });
    for (let x = x1 + 200; x < right; x += 450) s += v.ln([[x, cz + 19], [x, zj]], { w: LW.hair });
    s += v.box(x1, f.z0, 10, 80, { w: LW.thin }) + v.brk(right, f.z0 + 40, right, cz - 40) + v.brk(out - 15, z2, inn + 15, z2) + v.brk(out - 15, z1, inn + 15, z1) + level(v.X(right - 480), v.Y(f.z0), `${f.name} 바닥 +${nf(f.z0)}`);
    s += v.labels(colR, [[inn + 300, ds.mid[0], `${B.st1[0].n} ${B.st1[0].t}`], [inn + 400, ds.mid[1], `${B.st1[1].n} ${B.st1[1].t}`], [inn + 480, ds.mid[2], B.st1.slice(2).map(l => `${l.n} ${l.t}`).join(' / ')], [inn + 600, zj + B.joist * 0.75, B.frame ? `장선 ${B.joist} @${B.pitch}, 사이 흡음재(구조도 우선)` : `철근콘크리트 슬래브 ${B.joist}`], [inn + 700, cz + 10, '천장 석고보드 2겹 19']], { w: 48, top: v.Y(z2) - 2, bottom: v.Y(z1) + 8 }); });
  /* 3. 처마·지붕 */
  { const v = vs[vs.length - 1], [z1] = parts[parts.length - 1], ceil = v.box(inn, cz, right - inn, 19, { w: LW.main, fill: '#e4e4e4' });
    if (flat) { const zt = r.z0 - B.flatTop, h = B.flatJ, zp = r.z0 + 600; s += wall(v, z1, zp) + v.box(S.x0, zt - h, right - S.x0, h, { h: B.frame ? null : 'concrete', gap: 2.6, w: LW.cut }); if (B.frame) s += v.box(S.x1 + 30, zt - h + 15, right - S.x1 - 40, h - 30, { h: 'insul', gap: 5, w: LW.hair }) + v.box(S.x0, zt - h, 38, h, { h: 'wood', w: LW.cut });
      s += v.box(inn, zt, right - inn, B.flatTop - 5, { h: 'insul', gap: 4, w: LW.thin }) + v.ln([[right, r.z0], [inn + 60, r.z0], [inn, r.z0 + 60], [inn, zp]], { w: 0.8 }) + v.box(out - 40, zp, inn - out + 80, 40, { fill: '#888', w: LW.main }) + ceil + v.brk(right, r.z0 + 60, right, cz - 40);
      s += v.dv(r.z0, zp, right - 160, '600') + level(v.X(right - 560), v.Y(r.z0), `옥상 바닥 +${nf(r.z0)}`);
      s += v.labels(colR, [[inn + 20, zp + 20, '금속 두겁(안쪽으로 물매 주기)'], [inn + 2, r.z0 + 250, '방수시트 300 이상 치켜올려 고정'], [inn + 420, r.z0, '노출 방수시트(TPO·PVC 등)'], [inn + 520, zt + 50, `${B.frame ? `비드법 2종 ${B.roofIns}` : '비드법 2종 220(110 두 겹)'}+방습층+경사 바탕(물매 1/50)`], [inn + 620, zt - h / 2, B.frame ? `OSB 18+장선 ${h}, 사이 글라스울 R37` : `철근콘크리트 슬래브 ${h}`], [inn + 720, cz + 10, '천장 석고보드 2겹 19']], { w: 48, top: AREA.y + 4, bottom: v.Y(z1) });
    } else { const zl = un(eave), us = [eave, right], mono = r.type === '외쪽', soff = zl - 12;
      s += wall(v, z1, x => un(x)); if (B.frame) { const pz = un(S.x0) - 2; s += v.pg([[S.x0, pz - 76], [S.x1, pz - 76], [S.x1, un(S.x1)], [S.x0, un(S.x0)]], { w: LW.cut }) + v.ln([[S.x0, pz - 38], [S.x1, pz - 38]], { w: LW.main }); }
      // 단열
      const ins = (lo, hi) => { const a = inn, m = Math.round((right - a) / 90), pts = []; for (let i = 0; i <= m; i++) { const x = a + (right - a) * i / m; if (hi(x) > lo(x) + 15) pts.push([x, i % 2 ? hi(x) : lo(x)]); } return v.ln(pts, { w: 0.12, color: '#555' }); };
      s += v.pg([[eave, rt(eave) + ROOF_FIN], [right, rt(right) + ROOF_FIN], [right, un(right)], [eave, zl]], { w: LW.cut }) + v.ln(us.map(x => [x, rt(x)]), { w: LW.main });
      if (B.frame) s += v.ln(us.map(x => [x, rt(x) - 11]), { w: LW.thin }); else { const q = [[eave, zl + sh], [right, un(right) + sh], [right, un(right)], [eave, zl]]; s += v.pg(q, { w: LW.main }) + hatch(v.P(q), 'concrete', { gap: 2.6 }) + hatch(v.P([[eave + 60, zl + sh + 60 * pit], [right, un(right) + sh], [right, rt(right) - 12 * sl], [eave + 60, rt(eave + 60) - 12 * sl]]), 'insul', { gap: 5 }) + v.ln(us.map(x => [x, rt(x) - 12 * sl]), { w: LW.thin }); }
      if (B.frame) s += ins(x => un(x) + 8, x => rt(x) - 55 * sl) + v.ln(us.map(x => [x, rt(x) - 51 * sl]), { w: LW.hair, dash: 'dash' }) + v.pg([[inn, un(inn)], [right, un(right)], [right, un(right) - B.roofIns * sl], [inn, un(inn) - B.roofIns * sl]], { w: LW.thin, h: 'insul', gap: 2 });
      s += ceil; if (B.frame) { if (over > 100) s += v.box(eave, soff, out - eave, 12, { fill: '#ddd', w: LW.main }) + v.box(eave - 25, soff - 10, 25, rt(eave) - soff + 20, { h: 'wood', w: LW.main }); if (over > 300) s += v.box(eave + 120, soff - 1, 80, 14, { fill: '#fff', w: LW.thin }); }
      s += v.ln([[eave - 30, rt(eave) - 20], [eave - 30, rt(eave) - 120], [eave - 140, rt(eave) - 120], [eave - 140, rt(eave) - 10], [eave - 130, rt(eave) - 10]], { w: 0.6 });
      s += v.brk(right, rt(right) + 60, right, cz - 40) + v.dv(cz, r.z0, right - 120, nf(r.z0 - cz), { bg: true }); if (over > 100) s += v.dh(eave, out, soff - 190, `처마 ${nf(out - eave)}`, { from: soff });
      const rx = 620; s += v.ln([[rx - 260, rt(rx) + 110], [rx, rt(rx) + 110], [rx, rt(rx) + 110 + 260 * pit]], { w: LW.thin }) + v.ln([[rx - 260, rt(rx) + 110], [rx, rt(rx) + 110 + 260 * pit]], { w: LW.thin }) + v.tx(rx - 130, rt(rx) + 40, '10', { size: 2 }) + v.tx(rx + 40, rt(rx) + 130, nf(pit * 100) / 10, { size: 2, anchor: 'start' });
      s += v.labels(colR, [[inn + 820, rt(inn + 820) + 20, `${fin.roof}+통기 쫄대`], [inn + 640, rt(inn + 640), `방수시트+${B.frame ? 'OSB 11' : '합판 12'}`], [inn + 500, un(inn + 500) + sh * 0.4, B.frame ? `서까래 ${B.rafter} @${B.pitch}, 사이 글라스울 R37. 위쪽 통기 틈 40` : `철근콘크리트 경사 슬래브 ${B.rafter}`], B.frame ? [inn + 700, un(inn + 700) - 25, `비드법 2종 ${B.roofIns}+방습층(이음 테이프)`] : [inn + 700, un(inn + 700) + sh + 110, '비드법 2종 220(110 두 겹, 이음 엇갈림)'], [inn + 780, cz + 10, '천장 석고보드 2겹 19']], { w: 48, top: AREA.y + 4, bottom: v.Y(z1) });
      s += v.labels(colL, [[eave - 85, rt(eave) - 119, '물받이(거터) 125, 10m에 50 기울기'], ...(B.frame && over > 100 ? [[eave - 12, rt(eave) - 160, '처마 옆판 2×8+금속 덮개'], [eave + 160, soff + 5, '통기형 처마 밑판+방충망']] : []), ...(B.frame ? [[S.x0 + 70, un(S.x0) - 50, `${wood ? '깔도리 2겹' : '상부 트랙'}+서까래 고정 철물(강풍 대비)`]] : [])], { left: true, w: colL - AREA.x - 5, top: AREA.y + 4, bottom: v.Y(z1) - 4 }); } 
    s += v.brk(out - 15, z1, inn + 15, z1); }
  /* 4. 벽 층: 기초 조각 위쪽에서 왼쪽으로 한꺼번에 */
  { const v = vs[0], z = parts[0][1] - 90, list = L.filter(l => !(l.t < 1)), y0 = v.Y(z) + 7, x = colL, xe = v.X(L[L.length - 1].x1 - 5); s += line(x, v.Y(z), xe, v.Y(z), { w: LW.thin }) + line(x, v.Y(z), x, y0 + (list.length - 1) * 3.5, { w: LW.thin });
    list.forEach((l, i) => { const yy = y0 + i * 3.5; s += line(x - 1.2, yy, x, yy, { w: LW.thin }) + text(x - 2, yy, l.t >= 5 ? nt(l) : l.name, { size: 2.3, anchor: 'end', mid: true }) + v.dot((l.x0 + l.x1) / 2, z, 8); }); s += text(x - 2, y0 - 4, `외벽 ${nf(B.T)} (위가 바깥)`, { size: 2.5, bold: true, anchor: 'end', mid: true }); }
  const by = AREA.y + AREA.h - 8; s += title(ox + 45, by, '주단면상세도', n) + scaleBar(AREA.x + 6, by + 3, 1 / n);
  // 오른쪽: 층마다 하는 일
  const tx = colR + 56, tb = table(tx, AREA.y + 12, [{ w: 28, label: '외벽 층(밖→안)' }, { w: 333 - tx - 28, label: '하는 일과 흔한 실수' }], L.map(l => [l.t >= 5 ? nt(l) : l.name, ROLE.find(q => q[0].test(l.name))?.[1] || '구조도·시방서 확인']), { size: 2.3 });
  s += text(tx, AREA.y + 8, '층마다 하는 일', { size: 3.2, bold: true, anchor: 'start' }) + tb.svg;
  return sheet({ id: 'sec-wall', no, title: '주단면상세도', scale: `1:${n}`, project, body: s, notes: [
    '벽 한 줄을 기초부터 지붕까지 자른 그림. 지그재그 선은 같은 벽이 이어져 줄여 그린 자리.', `벽 두께 합계 ${nf(B.T)}. 방 치수는 벽 중심선 기준이라 실제 방 안쪽은 벽 절반씩 줄어든다.`,
    '단열은 기초 옆→벽→지붕까지 끊기지 않게. 끊긴 자리에 결로와 곰팡이가 생긴다.', '방습층(실내 쪽)은 이음을 테이프로 붙이고, 콘센트·배관 구멍은 기밀 처리.', '투습방수지는 아래부터 위로, 위 장이 아래 장을 덮게 150 이상 겹침.',
    '서까래·장선·기초 철근 크기는 대표값(기준값, 확인 필요). 구조도(S)가 먼저다.', '기초 접합은 D-101, 벽 층과 열관류율은 D-102 상세 참조.'] });
}
