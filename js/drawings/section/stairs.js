// 계단 단면: 평면도(plan-parts.stairSpec)와 같은 단수·디딤 폭으로 그린다. 새 가정 없음.
import { LW, AREA, C, sheet, line, rect, poly, text, dimH, dimV, level, hatch, viewTitle, pickScale, scaleBar, table } from '../frame.js';
import { stairSpec, innerRect } from '../plan-parts.js';
import { floorStack, stackT, isFrame, nf } from '../details/common.js';

/** 단면도 안의 계단. cut 이 계단 길이 방향이면 톱니 옆모습, 가로지르면 챌판이 층층이 보이는 정면. 반환 {svg, spec} */
export function stairProfile(project, d, f, room, cut, T, { force = false } = {}) {
  const { X, Y, k } = T, I = innerRect(room, f), sp = stairSpec(room, I, f.height), vert = I.h >= I.w, L = vert ? I.h : I.w, W = vert ? I.w : I.h, z0 = f.z0; let s = '';
  // 평면도와 같은 방향: 세로 계단은 남→북으로 오름(u=y 반대), 가로 계단은 서→동
  const U = t => vert ? I.y + I.h - t : I.x + t, P = (t, z) => [X(U(t)), Y(z)], along = force || (cut.axis === 'x') === vert, { n, rise, tread: g } = sp;
  if (!along) { const a = vert ? I.x : I.y, w = W; const up1 = Math.ceil(n / 2); for (let i = 1; i <= n; i++) s += line(X(a + (sp.turn && i > up1 ? w / 2 : 0)), Y(z0 + i * rise), X(a + (sp.turn && i < up1 ? w / 2 : w)), Y(z0 + i * rise), { w: LW.hair });
    if (sp.turn) s += line(X(a + w / 2), Y(z0), X(a + w / 2), Y(z0 + f.height), { w: LW.thin }); return { svg: `<g opacity="0.6">${s}</g>`, spec: sp }; }
  const v = (cut.at - (vert ? I.x : I.y)) / W; // 자른 자리가 계단 폭의 어디인가
  const flight = (t0, dir, i0, cnt, isCut) => { // i0단까지 오른 높이에서 cnt번 더 오른다. 첫 챌판이 t0
    const top = [], z = i => z0 + i * rise; let t = t0; top.push(P(t, z(i0))); for (let i = 1; i <= cnt; i++) { top.push(P(t, z(i0 + i))); if (i < cnt) { t += dir * g; top.push(P(t, z(i0 + i))); } }
    const th = 190, low = [P(t, z(i0 + cnt) - th - 60), P(t0 + dir * g * (i0 ? 0 : 1.2), Math.max(z0, z(i0) - (i0 ? th + 60 : 0)))], pg = [...top, ...low];
    let o = poly(pg, { fill: isCut ? '#fff' : '#fafafa', w: isCut ? LW.cut : LW.thin }) + (isCut ? hatch(pg, isFrame(project.house.system) ? 'wood' : 'concrete', { gap: isFrame(project.house.system) ? 1 : 2, w: 0.07, color: '#555' }) : '');
    const h1 = P(t0, z(i0 + 1) + 900), h2 = P(t, z(i0 + cnt) + 900); o += line(...h1, ...h2, { w: LW.main }); for (let i = 1; i <= cnt; i += 1) { const q = t0 + dir * g * (i - 0.5); if (i < cnt) o += line(...P(q, z(i0 + i)), X(U(q)), Y(z(i0 + i) + 900 + rise * 0.5), { w: LW.hair }); }
    return { svg: o, end: t };
  };
  if (sp.turn) {
    const m = Math.ceil(n / 2) - 1, m2 = n - 2 - m, st = L - W / 2 - m * g, zl = z0 + (m + 1) * rise, landing = isC => { const p = P(L - W / 2, zl), q = P(L, zl), x = Math.min(p[0], q[0]); return rect(x, Y(zl), Math.abs(q[0] - p[0]), 200 * k, { fill: '#fff', w: isC ? LW.cut : LW.thin }) + (isC ? hatch({ x, y: Y(zl), w: Math.abs(q[0] - p[0]), h: 200 * k }, isFrame(project.house.system) ? 'wood' : 'concrete', { gap: 1.2, w: 0.07, color: '#555' }) : ''); };
    const first = v < 0.5, A = flight(st, 1, 0, m + 1, first), B = flight(L - W / 2, -1, m + 1, m2 + 1, !first); // 보는 쪽(동·북)에 따라 뒤쪽 것부터
    s += vert ? (first ? B.svg + A.svg : B.svg) : (first ? A.svg : A.svg + B.svg); s += landing(true);
  } else { const Lr = (n - 1) * g, st = Math.max(0, L - Lr); s += flight(st, 1, 0, n, true).svg; }
  const eT = sp.turn ? L - W / 2 - (n - 2 - (Math.ceil(n / 2) - 1)) * g : 0; return { svg: s, spec: sp, U, I, L, W, vert, arr: eT > 60 ? [U(0), U(eT)].sort((a, b) => a - b) : null }; // arr=윗층 도착 바닥 구간
}

/** 계단 단면 시트. 두 갈래 계단이면 두 줄 모두 보이게 */
export function stairSheet(project, d, f, room, B, no) {
  const I = innerRect(room, f), sp = stairSpec(room, I, f.height), vert = I.h >= I.w, up = d.floors[f.index + 1], a = (vert ? I.y : I.x) - 500, b = (vert ? I.y + I.h : I.x + I.w) + 500, zlo = f.z0 - 500, zhi = up.z0 + up.ceiling + 100;
  const n = pickScale(b - a, zhi - zlo, 190, AREA.h - 46, [20, 25, 30, 40, 50, 60, 80, 100]), k = C(n), w = (b - a) * k, ox = AREA.x + 28, oy = AREA.y + 8 + zhi * k, T = { k, X: u => ox + (u - a) * k, Y: z => oy - z * k }, { X, Y } = T;
  const frame = isFrame(project.house.system), con = frame ? 'wood' : 'concrete', cut = { axis: vert ? 'x' : 'y', at: (vert ? I.x : I.y) + (vert ? I.w : I.h) * 0.25 }, box = (u, z, ww, h, ht, lw = LW.main) => rect(X(u), Y(z + h), ww * k, h * k, { fill: '#fff', w: lw }) + (ht ? hatch({ x: X(u), y: Y(z + h), w: ww * k, h: h * k }, ht, { gap: ht === 'wood' ? 1.2 : 2.4, w: 0.07, color: '#555' }) : '');
  const u0 = vert ? I.y : I.x, u1 = vert ? I.y + I.h : I.x + I.w, st = stackT(B.st1); let s = '';
  // 양 끝 벽(두께 표시는 잘린 자리까지), 1층 바닥
  s += box(a, f.z0 - stackT(B.st0), b - a, stackT(B.st0), null) + box(a, f.z0 - stackT(B.st0) - 200, b - a, 200, 'concrete');
  [[a + 350, 150], [u1, 150]].forEach(([u, ww]) => { s += box(u, f.z0, ww, zhi - f.z0, null, LW.cut); });
  s += rect(X(u0), Y(up.z0 + up.ceiling), (u1 - u0) * k, 100 * k, { fill: '#ddd', w: LW.thin });
  const r = stairProfile(project, d, f, room, cut, T, { force: true }); s += r.svg;
  // 윗층 도착 바닥: 계단이 닿는 끝
  const Lr = vert ? I.h : I.w, W = vert ? I.w : I.h, m = Math.ceil(sp.n / 2) - 1, m2 = sp.n - 2 - m, endT = sp.turn ? Lr - W / 2 - m2 * sp.tread : Lr, eU = r.U(endT), wallU = sp.turn ? (vert ? u1 : u0) : eU;
  if (sp.turn && Math.abs(wallU - eU) > 60) { const x = Math.min(eU, wallU); s += box(x, up.z0 - st, Math.abs(wallU - eU), st, null, LW.thin) + box(x, up.z0 - st - B.joist, Math.abs(wallU - eU), B.joist, con); }
  // 치수·레벨
  const xr = X(u1 + 150) + 3; s += level(xr + 3, Y(f.z0), `${f.name} 바닥 +${nf(f.z0)}`) + level(xr + 3, Y(up.z0), `${up.name} 바닥 +${nf(up.z0)}`) + line(X(u1), Y(up.z0), xr + 3, Y(up.z0), { w: LW.hair, dash: 'center' });
  const xl = X(a + 350) - 6; s += dimV(Y(up.z0), Y(f.z0), xl - 6, nf(f.height), { from: xl });
  if (sp.turn) { const zl = f.z0 + (m + 1) * sp.rise; s += dimV(Y(up.z0), Y(zl), xl, `${sp.n - m - 1}단`, { from: xl + 4 }) + dimV(Y(zl), Y(f.z0), xl, `${m + 1}단`, { from: xl + 4 }); const y = Y(f.z0 - stackT(B.st0) - 200) + 7, p = X(r.U(Lr - W / 2)), q = X(r.U(Lr)), t = X(r.U(Lr - W / 2 - m * sp.tread)); s += dimH(p, q, y, `계단참 ${nf(W / 2)}`, { from: y - 5 }) + dimH(t, p, y, `${m}×${nf(sp.tread)}=${nf(m * sp.tread)}`, { from: y - 5 }); }
  else { const y = Y(f.z0 - stackT(B.st0) - 200) + 7, t = Math.max(0, Lr - (sp.n - 1) * sp.tread); s += dimH(X(r.U(t)), X(r.U(Lr)), y, `${sp.n - 1}×${nf(sp.tread)}=${nf((sp.n - 1) * sp.tread)}`, { from: y - 5 }); }
  s += viewTitle(ox + w / 2, Y(zlo) + 20, '계단 단면도', `1:${n}`) + scaleBar(AREA.x + 6, Y(zlo) + 28, k);
  const hand = sp.turn ? W / 2 - 50 : W;
  // 머리 위 높이: 곧은 계단은 윗층 바닥 끝(개구부 시작) 아래에서 잰다. 여기선 계단실 전체가 뚫려 있어 천장까지
  const rows = [['단 수', `${sp.n}단`, '층 높이 ÷ 180 이하'], ['단높이(한 칸 높이)', nf(sp.rise), '180 이하 권장'], ['단너비(발 딛는 깊이)', nf(sp.tread), sp.tread >= 240 ? '240 이상 권장, 맞음' : '240 미만. 계단실을 늘려'], ['계단 폭', nf(hand), hand >= 850 ? '850 이상 권장, 맞음' : '850 미만. 짐이 안 올라가'],
    ['2×단높이+단너비', nf(2 * sp.rise + sp.tread), 2 * sp.rise + sp.tread >= 550 && 2 * sp.rise + sp.tread <= 650 ? '걷기 편한 범위(550~650)' : '550~650 밖. 조정'], ['난간 높이', '900(제안)', '살 간격 100 이하 권장'], ['머리 위 높이', '자동 계산 안 함', '2,100 이상(피난·방화규칙 제15조). 현장에서 재기']];
  const tx = 238, tb = table(tx, AREA.y + 14, [{ w: 34, label: '항목' }, { w: 20, label: '이 집', align: 'middle' }, { w: 335 - tx - 58, label: '기준' }], rows, { size: 2.4 }); s += text(tx, AREA.y + 10, '계단 치수', { size: 3.2, bold: true, anchor: 'start' }) + tb.svg;
  return sheet({ id: 'sec-stair', no, title: '계단 단면도', scale: `1:${n}`, project, body: s, notes: ['단 수와 디딤 폭은 평면도와 같은 계산. 층 높이를 180 이하로 나눠 정함.', '한 단이라도 높이가 다르면 발이 걸린다. 마감재 두께를 넣고 다시 나눌 것.', '권장값(180·240·850)은 편하게 쓰는 치수로 잡은 설계 기준값. 법정 치수는 건축사·관할 확인 필요.', '높이 1m 넘는 계단은 양옆에 난간이나 벽(피난·방화규칙 제15조, 2026-12-30 확인).', '옆판·디딤판 두께와 고정 철물은 구조도와 계단업체 시공도로 확정.', '계단실 벽 스위치는 위아래 두 곳에서 켜고 끄는 3로로.'] });
}
