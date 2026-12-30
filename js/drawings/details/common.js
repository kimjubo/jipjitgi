// 상세도 공용: 실제 mm로 그리는 작은 좌표계 + 구조방식별 층 정보. DOM 없음.
import * as F from '../frame.js';
import { SYSTEMS, systemLayers } from '../../core/model.js';
const { LW } = F;

/** view(ox, oy, 분모) : 종이 (ox,oy)=실제 (0,0). x=오른쪽, z=위. 모든 그리기 함수는 SVG 문자열 */
export function view(ox, oy, n) {
  const k = 1 / n, X = x => ox + x * k, Y = z => oy - z * k, P = pts => pts.map(p => [X(p[0]), Y(p[1])]);
  const v = {
    k, n, X, Y, P,
    /** 다각형. o.h=해칭 이름, o.gap=해칭 간격 */
    pg(pts, o = {}) { const q = P(pts); return F.poly(q, { w: o.w ?? LW.main, fill: o.fill || '#fff', dash: o.dash }) + (o.h ? F.hatch(o.box ? { x: Math.min(q[0][0], q[2][0]), y: Math.min(q[0][1], q[2][1]), w: Math.abs(q[2][0] - q[0][0]), h: Math.abs(q[2][1] - q[0][1]) } : q, o.h, { gap: o.gap }) : ''); },
    /** 왼쪽 아래 (x,z)에서 폭 w, 높이 h 상자 */
    box(x, z, w, h, o = {}) { return v.pg([[x, z], [x + w, z], [x + w, z + h], [x, z + h]], { ...o, box: true }); },
    ln: (pts, o = {}) => F.poly(P(pts), { close: false, w: o.w ?? LW.main, dash: o.dash, color: o.color }),
    dot: (x, z, r, o = {}) => F.circle(X(x), Y(z), r * k, { fill: o.fill || '#000', w: o.w ?? LW.thin }),
    tx: (x, z, s, o) => F.text(X(x), Y(z), s, o),
    /** 가로 치수: z 높이에. from=보조선 시작 z */
    dh: (x1, x2, z, label, o = {}) => F.dimH(X(x1), X(x2), Y(z), label ?? F0(x2 - x1), { ...o, from: o.from == null ? undefined : Y(o.from) }),
    dv: (z1, z2, x, label, o = {}) => F.dimV(Y(z2), Y(z1), X(x), label ?? F0(z2 - z1), { ...o, from: o.from == null ? undefined : X(o.from) }),
    /** 잘린 표시(지그재그) */
    brk(x1, z1, x2, z2) { const a = [X(x1), Y(z1)], b = [X(x2), Y(z2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = L / 2, q = (t, s) => [a[0] + u[0] * t - u[1] * s, a[1] + u[1] * t + u[0] * s];
      return F.poly([q(-2, 0), q(m - 1.5, 0), q(m - 0.6, 2), q(m + 0.6, -2), q(m + 1.5, 0), q(L + 2, 0)], { close: false, w: LW.thin }); },
    /** 지시선 묶음. list=[[x,z,'글'],...] 실제 좌표를 가리키고 글자는 종이 x=col 세로줄에 겹치지 않게 놓는다 */
    labels(col, list, o = {}) {
      const s = o.size || 2.3, lh = s * 1.4, n = Math.max(6, (o.w || 60) / s), top = o.top ?? F.AREA.y + 4, bot = o.bottom ?? F.AREA.y + F.AREA.h - 4;
      const it = list.map(([x, z, t]) => { const r = F.wrap(t, n); return { px: X(x), py: Y(z), r, h: r.length * lh + 1.3 }; });
      if (!o.keep) it.sort((a, b) => a.py - b.py);
      let y = top; for (const i of it) { i.y = Math.max(y, i.py - lh / 2); y = i.y + i.h; }
      let lim = bot; for (const i of [...it].reverse()) { if (i.y + i.h > lim) i.y = lim - i.h; lim = i.y; }
      return it.map(i => F.leader(i.px, i.py, col, i.y + lh / 2, i.r, { size: s, left: o.left })).join('');
    }
  };
  return v;
}
const F0 = v => Math.round(v).toLocaleString('en-US');
export const nf = F0;

export const sysOf = p => SYSTEMS[p.house.system] ? p.house.system : '목구조';
export const isFrame = s => s === '목구조' || s === '경량철골';           // 뼈대+판재 방식
const STRUCT = /스터드|철근콘크리트|시멘트벽돌/;
/** 외벽·내벽 층. x0..x1 은 구조체 바깥면을 0으로 둔 위치(−=바깥, +=안쪽) */
export function layers(sys, ext = true, climate) {
  const L = systemLayers(sys, climate, ext), i = Math.max(0, L.findIndex(l => STRUCT.test(l[0]))); let x = -L.slice(0, i).reduce((a, l) => a + l[1], 0);
  return L.map((l, j) => { const o = { name: l[0], t: l[1], lam: l[2], x0: x, x1: x + l[1], struct: j === i, h: hatchOf(l[0]) }; x += l[1]; return o; });
}
export const hatchOf = n => /외단열|단열재|스터드|글라스울/.test(n) ? 'insul' : /콘크리트/.test(n) ? 'concrete' : /벽돌|조적/.test(n) ? 'brick' : /OSB|합판/.test(n) ? 'wood' : null;
/** 열관류율. 통기층이 있으면 그 바깥은 뺀다. 표면저항 실내 0.11, 실외 0.043 (통기층 뒤는 0.11) — 설계기준 별표5 원문 대조 */
export function wallU(sys, ext = true, climate) {
  const L = layers(sys, ext, climate), vi = ext ? L.findIndex(l => l.name.includes('통기층')) : -1;
  const rows = L.map((l, i) => ({ ...l, R: vi >= 0 && i <= vi ? null : l.lam > 0 ? l.t / 1000 / l.lam : l.name === '공기층' ? 0.086 : 0 }));
  const Rsi = 0.11, Rso = !ext ? 0.11 : vi >= 0 ? 0.11 : 0.043, R = Rsi + Rso + rows.reduce((a, r) => a + (r.R || 0), 0);
  return { rows, Rsi, Rso, R, U: 1 / R };
}
/** 바닥 난방 층(위→아래). ground=1층(기초 위), 아니면 위층. 중부1은 온수관 밑 60% 규정(설계기준 제6조제3호) 때문에 같은 두께의 경질우레탄을 쓴다 */
export function floorStack(sys, ground, fin = '강마루', climate = '') {
  if (ground) return [{ n: `${fin}+접착제`, t: 10 }, { n: '방통 모르타르(온수관 묻힘)', t: 50, pipe: true }, { n: climate === '중부1' ? '경질우레탄 보드' : '압출법 단열재(XPS)', t: 70, h: 'insul' }];
  if (isFrame(sys)) return [{ n: `${fin}+접착제`, t: 7 }, { n: '방통 모르타르(온수관 묻힘)', t: 40, pipe: true }, { n: 'OSB 바닥판(접착제+나사)', t: 18, h: 'wood' }];
  return [{ n: `${fin}+접착제`, t: 10 }, { n: '방통 모르타르(온수관 묻힘)', t: 50, pipe: true }, { n: '기포콘크리트', t: 40, h: 'gravel' }, { n: '층간 완충재', t: 30, h: 'insul' }];
}
/** 층 이름+두께. 이름에 이미 같은 숫자가 있으면 겹쳐 쓰지 않는다 */
export const nt = l => { const n = l.name || l.n; return new RegExp(`(^|\\D)${l.t}(\\D|$)`).test(n) ? n : `${n} ${l.t}`; };
export const stackT = s => s.reduce((a, l) => a + l.t, 0);
/** 바닥 층을 x1~x2, 맨 위 z=top 에 그린다. {svg, mid:[각 층 가운데 z]} */
export function drawStack(v, st, x1, x2, top, o = {}) {
  let z = top, svg = ''; const mid = [];
  for (const l of st) {
    svg += v.box(x1, z - l.t, x2 - x1, l.t, { h: l.h, gap: l.h === 'gravel' ? 1.6 : undefined, w: LW.thin }); mid.push(z - l.t / 2);
    if (l.pipe) { for (let x = x1 + (o.first ?? 100); x < x2 - 30; x += o.pitch || 200) svg += v.dot(x, z - l.t + 12, 10, { fill: '#fff', w: LW.main }) + v.dot(x, z - l.t + 12, 6.5, { fill: '#fff', w: LW.hair }); }
    z -= l.t;
  }
  return { svg, mid, bottom: z };
}
export const title = (x, y, t, n) => F.viewTitle(x, y, t, n ? '1:' + n : '');
/** 하자 막는 핵심. 도면 빈칸에 놓는 짧은 목록 */
export function keyBox(x, y, w, head, items, size = 2.4) {
  let cy = y + 5, s = F.text(x + 2, cy, head, { size: 2.9, bold: true, anchor: 'start' }); cy += 2;
  for (const t of items) { const rows = F.wrap(t, (w - 8) / size); cy += size * 1.1; s += F.circle(x + 3, cy - size * 0.35, 0.5, { fill: '#000', stroke: 'none' });
    rows.forEach((r, i) => { s += F.text(x + 5.5, cy + i * size * 1.38, r, { size, anchor: 'start' }); }); cy += (rows.length - 1) * size * 1.38 + size * 0.55; }
  return F.rect(x, y, w, cy - y + 1.5, { fill: '#fff', w: LW.thin }) + s;
}
export const REF = '치수는 대표 시공값이다. 구조도, 제품 시방서, 건축사 검토가 이 도면보다 먼저다.';
/** 외기에 직접 면하는 창·문 열관류율 한도(단독주택), W/㎡K. 건축물의 에너지절약설계기준 별표1(국토교통부고시 제2026-360호). 2026-12-30 별표 원문 대조. 창과 문의 한도는 중부1만 다르고(창 1.3, 문 1.5) 나머지는 같다 */
export const WIN_U = { 중부1: 1.3, 중부2: 1.5, 남부: 1.8, 제주: 2.2 };
export const DOOR_U = { 중부1: 1.5, 중부2: 1.5, 남부: 1.8, 제주: 2.2 };
export const climateOf = p => Object.keys(WIN_U).find(c => String(p.site?.climate || '').startsWith(c)) || '중부2';
