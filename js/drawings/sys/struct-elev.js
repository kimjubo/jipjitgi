// S-201 외벽 골조(배근) 입면: 바깥에서 본 모습. 단위 실제 mm.
import { LW, AREA, C, line, rect, poly, text, sheet, viewTitle, dimChain, dimV, pickScale, textW, level, hatch } from '../frame.js';
import { liveFloors, noOf, nf } from './base.js';
import { extRuns, wallH, header, pitchOf } from './struct-calc.js';
const FACE = { S: '남쪽', N: '북쪽', E: '동쪽', W: '서쪽' }, HAIR = { w: LW.hair, color: '#555' };

function drawRun(run, ctx, X0, Y0, n) { // (X0,Y0)=왼쪽 아래 종이 점
  const { base, H, fr, sys, roof, floor, PITCH } = ctx, k = C(n), L = run.len, ex = fr ? 70 : 100, flip = run.face === 'N' || run.face === 'E', U = u => X0 + (ex + (flip ? L - u : u)) * k, Z = z => Y0 - z * k;
  const bx = (u, z, w, h, o) => rect(Math.min(U(u), U(u + w)), Z(z + h), w * k, h * k, { w: LW.thin, fill: '#fff', ...o }), seg = (u1, z1, u2, z2, o) => line(U(u1), Z(z1), U(u2), Z(z2), { w: LW.thin, ...o });
  const top = u => { if (!roof || roof.type === '평지붕') return H; const p = run.dir === 'h' ? [run.a + u, run.at] : [run.at, run.a + u]; return Math.max(H, H + roof.zAt(...p) - floor.z1); };
  const O = run.openings.map(o => { const c = (run.dir === 'h' ? o.x : o.y) - run.a; return { a: c - o.w / 2, b: c + o.w / 2, w: o.w, z0: o.kind === 'window' ? o.sill + base : 0, z1: (o.kind === 'window' ? o.sill : 0) + o.h + base, o, h: header(ctx.project, ctx.d, floor, o) }; });
  let s = '', studs = 0; const t = sys === '경량철골' ? 42 : 38, lab = [];
  const pts = [0]; for (let i = 1; i < 60; i++) pts.push(L * i / 60); if (roof?.type === '박공') pts.push(L / 2); pts.push(L); pts.sort((a, b) => a - b); const gable = pts.some(u => top(u) > H + 60);
  if (fr) {
    const st = (u, z0, z1, o) => { studs += z1 - z0 > H * .8 ? 1 : 0; s += bx(u - t / 2, z0, t, z1 - z0, o); }, wood = sys === '목구조', bp = wood ? 38 : 42, tp = wood ? 76 : 42, zT = H - tp;
    s += bx(-ex, 0, L + 2 * ex, bp, { fill: '#ddd' }); O.filter(o => o.o.kind !== 'window').forEach(o => { s += bx(o.a, 0, o.w, bp, { fill: '#fff', stroke: 'none' }); });
    s += bx(-ex, zT, L + 2 * ex, tp / (wood ? 2 : 1), { fill: '#eee' }) + (wood ? bx(-ex, zT + 38, L + 2 * ex, 38, { fill: '#eee' }) : '');
    const J = o => o.h.jack * t, inOp = (u, m = 0) => O.find(o => u > o.a - J(o) - t - m && u < o.b + J(o) + t + m), ends = [-ex + t / 2, -ex + t * 1.5 + 4, L + ex - t / 2, L + ex - t * 1.5 - 4];
    ends.forEach(u => st(u, bp, zT, { fill: '#e8e8e4' })); run.joints.forEach(j => { const u = j - run.a; if (!inOp(u)) st(u, bp, zT, { fill: '#e8e8e4' }); });
    for (let u = PITCH; u < L - 60; u += PITCH) { const o = inOp(u, t / 2);
      if (!o) st(u, bp, zT); else if (u > o.a && u < o.b) { const hz = o.z1 + o.h.h; if (zT - hz > 60) s += bx(u - t / 2, hz, t, zT - hz); if (o.z0 > 100) s += bx(u - t / 2, bp, t, o.z0 - bp - 38); } }
    for (const o of O) { const g = J(o); for (const sd of [-1, 1]) { const e = sd < 0 ? o.a : o.b; for (let i = 0; i < o.h.jack; i++) s += bx(e + (sd < 0 ? -t * (i + 1) : t * i), bp, t, o.z1 - bp, { fill: '#e8e8e4' }); st(e + sd * (g + t / 2), bp, zT, { fill: '#e8e8e4' }); }
      const hh = Math.min(o.h.h, Math.max(90, zT - o.z1)); s += bx(o.a - g, o.z1, o.w + 2 * g, hh, { fill: '#cfcfca', w: LW.main }); if (o.z0 > 100) s += bx(o.a, o.z0 - 38, o.w, 38, { fill: '#e8e8e4' }); o.hh = hh; o.low = hh < o.h.h - 5; }
    if (gable) { for (let u = PITCH; u < L; u += PITCH) { const z = top(u); if (z > H + 60) s += bx(u - t / 2, H, t, z - H); } s += poly(pts.map(u => [U(u), Z(top(u))]), { close: false, w: LW.main }); }
    if (!wood) { const p = PITCH * 3; for (const u0 of [0, L - p]) if (!O.some(o => o.b > u0 && o.a < u0 + p) && L > p * 2) s += seg(u0, 0, u0 + p, H, { w: LW.main, dash: 'dash' }) + seg(u0, H, u0 + p, 0, { w: LW.main, dash: 'dash' }); }
    if (!floor.index) { const m = Math.max(1, Math.ceil((L - 600) / 1200)); for (let i = 0; i <= m; i++) { const u = 300 + (L - 600) * i / m; if (!O.some(o => o.o.kind !== 'window' && u > o.a - 60 && u < o.b + 60)) s += seg(u, 30, u, -190, { w: LW.main }) + seg(u - 25, -190, u + 25, -190, { w: LW.main }); } }
  } else {
    const rc = sys === '철근콘크리트', out = [[U(-ex), Z(0)], ...pts.map(u => [U(u === 0 ? -ex : u === L ? L + ex : u), Z(top(u))]), [U(L + ex), Z(0)]], open = (u, z) => O.find(o => u > o.a - 40 && u < o.b + 40 && z > o.z0 - 40 && z < o.z1 + 40), P = rc ? 200 : 0;
    s += poly(out, { fill: '#fff', w: LW.main });
    if (rc) { const runs = (fixed, a, b, vert) => { let c = a, seqs = []; for (const o of O) { const hit = vert ? fixed > o.a - 40 && fixed < o.b + 40 : fixed > o.z0 - 40 && fixed < o.z1 + 40; if (hit) seqs.push(vert ? [o.z0 - 40, o.z1 + 40] : [o.a - 40, o.b + 40]); } seqs.sort((p, q) => p[0] - q[0]); for (const [p, q] of [...seqs, [b, b]]) { if (p > c) s += vert ? seg(fixed, c, fixed, p, HAIR) : seg(c, fixed, p, fixed, HAIR); c = Math.max(c, q); } };
      for (let u = 0; u <= L + 1; u += L / Math.max(1, Math.round(L / P))) runs(u, 40, top(u) - 40, true); for (let z = 100; z < H - 40; z += P) runs(z, -ex + 40, L + ex - 40, false); }
    else { s += hatch(out, 'brick', { gap: 2.2, color: '#999' }); O.forEach(o => { s += bx(o.a, o.z0, o.w, o.z1 - o.z0, { stroke: 'none' }); }); s += bx(-ex, H - 90, L + 2 * ex, 300, { fill: '#e4e4e1', w: LW.main }); for (const u of [-ex, L + ex - 190]) s += bx(u, 0, 190, H - 90, { fill: '#e4e4e1', w: LW.main }); lab.push([L / 2, H + 60, '테두리보 190×300, 4-D13, 띠 D10@200']); }
    for (const o of O) { s += bx(o.a, o.z0, o.w, o.z1 - o.z0, { w: LW.main }); o.hh = o.h.h;
      if (rc) { const e = 60, r = 300, B = { w: .45 }; for (const u of [o.a - e, o.b + e]) s += seg(u, Math.max(40, o.z0 - r), u, Math.min(H - 40, o.z1 + r), B); for (const z of [o.z1 + e, ...(o.z0 > 100 ? [o.z0 - e] : [])]) s += seg(o.a - r, z, o.b + r, z, B); const q = 260; for (const [u, z, a, b] of [[o.a, o.z1, -1, 1], [o.b, o.z1, 1, 1], ...(o.z0 > 100 ? [[o.a, o.z0, -1, -1], [o.b, o.z0, 1, -1]] : [])]) s += seg(u + a * 40 - q * .7, z + b * 40 + a * b * q * .7, u + a * 40 + q * .7, z + b * 40 - a * b * q * .7, B); }
      else s += bx(o.a - 200, o.z1, o.w + 400, o.hh, { fill: '#e4e4e1', w: LW.main }); }
  }
  for (const o of O) { const c = (o.a + o.b) / 2, x = U(c), sz = 1.9, str = o.h.s, zc = o.z1 + o.hh / 2, wide = textW(str, sz) < o.w * k + 8; s += text(x, wide && o.hh * k > 2.4 ? Z(zc) : Z(o.z1) + 2, str, { size: sz, mid: true, bg: !(wide && o.hh * k > 2.4) }) + text(x, Z((o.z0 + o.z1) / 2) + 1, `${nf(o.w)}×${nf(o.o.h)}`, { size: 2, mid: true }); }
  lab.forEach(([u, z, t2]) => { s += text(U(u), Z(z), t2, { size: 1.9, mid: true, bg: true }); });
  // 치수
  const cuts = [0, ...O.flatMap(o => [o.a, o.b]), L]; s += dimChain('h', cuts.map(U), Z(0) + 7, null, { k, from: Z(0) + 3.5, below: true });
  s += dimV(Z(0), Z(H), X0 - 4, nf(H)) + seg(-ex - 60, base, L + ex + 60, base, { w: LW.hair, dash: 'dash', color: '#444' }) + text(Math.max(U(L + ex), U(-ex)) + 1.5, Z(base) - .6, 'FL', { size: 1.9, anchor: 'start' });
  const g = Math.max(...pts.map(top)); if (gable) s += dimV(Z(H), Z(g), X0 - 4, nf(g - H));
  s += text(X0 + (L + 2 * ex) * k / 2, Z(0) + 14.5, `${FACE[run.face]} 외벽 (${nf(L)})${fr ? ` · 온높이 기둥 ${studs}본` : ''}`, { size: 2.7, bold: true });
  return { svg: s, h: g * k, w: (L + 2 * ex) * k };
}

export function wallElevs(project, d) {
  const out = [], fs = liveFloors(d);
  for (const floor of fs) {
    const c = wallH(project, d, floor.index), roof = floor.index === d.floors.length - 1 || !d.floors[floor.index + 1]?.rooms.length ? d.mainRoof : null, runs = extRuns(floor).filter(r => r.len > 500), PITCH = pitchOf(project), ctx = { ...c, roof, floor, project, d, PITCH }, wood = c.sys === '목구조', steel = c.sys === '경량철골', rc = c.sys === '철근콘크리트';
    const maxL = Math.max(...runs.map(r => r.len)), n = pickScale(maxL + 200, 1, 304, 100, [50, 60, 80, 100, 150]), gap = 16, foot = 18;
    // 선반 쌓기: 폭 304, 높이 262
    const pages = [[]]; let x = 0, y = 0, rowH = 0; const PW = 304, PH = 258;
    for (const r of runs) { const probe = drawRun(r, ctx, 0, 0, n), w = probe.w + gap, h = probe.h + foot; if (x && x + w > PW + gap) { x = 0; y += rowH + 5; rowH = 0; } if (y + h > PH && (x || y)) { if (x === 0) { pages.push([]); y = 0; } else { x = 0; y += rowH + 5; rowH = 0; if (y + h > PH) { pages.push([]); y = 0; } } } pages[pages.length - 1].push({ r, x, y, h, row: y }); x += w; rowH = Math.max(rowH, h); }
    pages.forEach((pg, pi) => {
      const rows = new Map(); pg.forEach(q => rows.set(q.row, Math.max(rows.get(q.row) || 0, q.h))); let s = ''; pg.forEach(q => { s += drawRun(q.r, ctx, AREA.x + 13 + q.x, AREA.y + 6 + q.y + rows.get(q.row) - foot, n).svg; });
      const no = noOf('S-201', floor) + (pages.length > 1 ? String.fromCharCode(97 + pi) : ''), nm = (fs.length > 1 ? floor.name + ' ' : '') + (c.fr ? '외벽 골조 입면도' : rc ? '외벽 배근 입면도' : '외벽 조적·보강 입면도');
      const notes = wood ? [`기둥(스터드) 2x6(38×140) @${PITCH}.${PITCH === 406 ? ' 줄자의 16인치 눈금마다 하나.' : ''}`, '맨 아래 깔도리는 방부목, 맨 위는 두 겹. 위 깔도리 이음은 1,200 이상 엇갈리게(대표값).', '회색 진한 가로 부재=헤더. 진한 세로 부재=문·창 옆 기둥. 받침 기둥(잭) 수는 그림대로.', 'LVL·"계산" 표시는 구조기술사가 크기를 정해야 함. 보통 구조목으로 안 버팀.', '바깥에 OSB 11.1T. 못 간격 가장자리 150, 중간 300(대표값). 판 사이 3 틈.', '아래로 나온 선=앵커볼트 M12×300 @1,200 이하, 모서리·이음에서 300 안쪽(대표값).', '치수는 벽 중심선 기준. FL=마감 바닥. 문·창 구멍은 창호 업체 실측 크기+여유 10~15로 고친다.', '내벽 골조도 같은 방법. 헤더는 S-102에 적음.']
        : steel ? [`스틸 스터드 C140×40×10×1.0T @${PITCH}, 위아래 트랙(ㄷ자). 아연도금 Z275 확인.`, 'X 점선=강판 띠 가새(벽이 옆으로 밀리는 것을 막음). 폭·두께·나사 수는 구조계산.', '헤더 C200×1.6T 2겹. 폭 2,700 넘으면 H형강 보, 구조계산.', '아래로 나온 선=세트앵커 M12 @1,200 이하(대표값).', '배선 구멍은 공장 구멍만 쓴다. 현장에서 따면 힘이 약해짐.', '치수는 벽 중심선 기준. FL=마감 바닥.', '스틸하우스는 전문 제작업체의 구조계산서와 제작도가 이 도면보다 먼저.']
        : rc ? ['벽 200T. 세로·가로 D10@200 두 겹(물량표와 같은 대표값). 최종 배근은 구조계산서.', '굵은 선=문·창 둘레 보강 D16. 모서리 45° 철근은 금 가는 것을 막음.', '개구부 밖으로 300은 그림 표시. 실제 정착길이는 구조도(보통 철근 지름의 40배 안팎, 확인 필요).', '덮임(피복): 흙·비 닿는 면 40~50, 실내 면 20(대표값, 구조기준 원문 확인).', '콘크리트 이어 붓는 자리는 바닥 윗면. 지수재 설치.', '전선관은 철근 두 겹 사이로. 한곳에 몰리지 않게.', '치수는 벽 중심선 기준. FL=마감 바닥.', '배근 검측은 콘크리트 붓기 전. 감리자 확인 없이 붓지 않는다.']
        : ['벽돌벽 190(1.0B). 문·창 위는 인방을 양쪽 벽에 200 이상 걸친다.', '벽 꼭대기는 철근콘크리트 테두리보로 한 바퀴 묶는다. 모서리는 보강 기둥.', '조적조는 지진에 약함. 벽 길이·높이·보강은 구조기술사가 정해야 함.', '하루 쌓는 높이 1.2m 안팎(최대 1.5m). 줄눈 10(대표값).', '치장벽돌은 스테인리스 연결철물로 안쪽 벽과 묶는다.', '치수는 벽 중심선 기준. FL=마감 바닥.'];
      out.push(sheet({ id: no, no, title: nm, scale: '1:' + n, project, body: s, notes: [...notes, '바깥에서 바라본 모습. 구조안전 확인은 구조기술사(또는 법에서 정한 확인자) 몫.'] }));
    });
  }
  return out;
}
