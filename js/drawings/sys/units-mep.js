// 여러 집·가게 건물의 설비·전기 도면 보탬: 호수 표시와 경계선, 세대별 분전반 묶기, E-105 계량기·간선도, 난방·환기 층별 묶음.
import { LW, AREA, line, rect, circle, text, table, sheet, viewTitle } from '../frame.js';
import { inner, nf } from './base.js';
import { manyUnits } from '../units.js';
const memo = new WeakMap();
/** 층 객체에 세대 정보를 붙여 둔다(바탕 평면이 d 없이도 호수를 적게) */
export function tagFloors(d) { const us = manyUnits(d); if (us) for (const f of d.floors) memo.set(f, new Map(us.flatMap(u => u.rooms.filter(r => r.f.index === f.index).map(r => [r.id, u])))); return !!us; }
/** 세대 경계선을 그리고 호수 이름을 lab 에 맡긴다 */
export function unitMark(floor, t, lab) {
  const of = memo.get(floor); if (!of) return ''; let s = '';
  for (const w of floor.walls) if (!w.ext && of.get(w.rooms[0]) !== of.get(w.rooms[1])) s += line(...(w.dir === 'h' ? [t.X(w.a), t.Y(w.at), t.X(w.b), t.Y(w.at)] : [t.X(w.at), t.Y(w.a), t.X(w.at), t.Y(w.b)]), { w: .4, dash: 'site', color: '#b3261e' });
  const us = new Map(); for (const r of floor.rooms) { const u = of.get(r.id); if (u && u.kind !== 'common' && (!us.has(u) || us.get(u).w * us.get(u).h < r.w * r.h)) us.set(u, r); }
  for (const [u, r] of us) { const b = inner(floor, r); lab.add(t.X(b.x + b.w / 2), t.Y(b.y) + 4, u.name, { size: 2.8, bold: true, center: true, pri: 30, bg: true, fill: '#b3261e', r: 1, within: [t.X(b.x), t.Y(b.y), t.X(b.x + b.w), t.Y(b.y + b.h)] }); }
  return s;
}
/** 회로 구성이 같은 집끼리 묶는다 → [{names, E}] */
export function panelGroups(E) { const g = new Map(); for (const e of E.units) { const k = e.circuits.map(c => c.use.replace(/^(전등|콘센트) \d+층 /, '$1 ') + c.va + c.cnt).join(); g.has(k) ? g.get(k).names.push(e.unit.name) : g.set(k, { names: [e.unit.name], E: e }); } return [...g.values()]; }

/** E-105 계량기함·간선 계통도 */
export function meterSheet(project, E, ELEC) {
  const us = E.units, n = us.length, X = AREA.x + 10, top = AREA.y + 22, step = Math.min(18, 220 / n), bx = X + 58; let s = viewTitle(AREA.x + 76, AREA.y + 8, '전력량계·간선 계통도');
  const mid = top + (n - 1) * step / 2; s += rect(X, mid - 6, 24, 12, { w: LW.main }) + text(X + 12, mid - 1.4, '한전 인입', { size: 2.4, bold: true, mid: true }) + text(X + 12, mid + 2.4, `합계 ${E.load.kw}kW`, { size: 2.1, mid: true }) + line(X + 24, mid, X + 32, mid, { w: LW.main }) + rect(X + 32, mid - 4, 16, 8, { w: LW.main, fill: '#fff' }) + text(X + 40, mid, '인입 개폐기', { size: 2, mid: true }) + line(X + 48, mid, bx, mid, { w: LW.main });
  if (n > 1) s += line(bx, top, bx, top + (n - 1) * step, { w: .8 }); s += rect(bx + 4, top - 6.5, 22, (n - 1) * step + 13, { w: LW.thin, dash: 'dash' }) + text(bx + 15, top - 8, '계량기함', { size: 2.3, bold: true });
  us.forEach((e, i) => { const y = top + i * step, k = Math.min(3.6, step * .42); s += line(bx, y, bx + 11, y, { w: LW.main }) + circle(bx + 15, y, k, { w: LW.main, fill: '#fff' }) + text(bx + 15, y, 'Wh', { size: k * .7, bold: true, mid: true }) + line(bx + 19, y, bx + 52, y, { w: LW.main }) + text(bx + 39, y - 1.3, `간선 ${e.load.feeder}`, { size: 1.9 }) + rect(bx + 52, y - k, 30, k * 2, { w: LW.main, fill: '#eee' }) + text(bx + 67, y, `${e.unit.name} 분전반`, { size: 2.1, bold: true, mid: true }); });
  const tb = table(AREA.x + 162, AREA.y + 14, [{ w: 28, label: '나눔', align: 'middle' }, { w: 24, label: '회로 수', align: 'middle' }, { w: 32, label: '설비용량(VA)', align: 'end' }, { w: 32, label: '최대수요(VA)', align: 'end' }, { w: 24, label: '주차단기', align: 'middle' }, { w: 18, label: '계약(kW)', align: 'end' }],
    [...us.map(e => [e.unit.name, String(e.circuits.filter(c => c.kind !== 'spare').length), nf(e.load.total), nf(e.load.demand), e.load.main + 'A', String(e.load.kw)]), ['합계', '', nf(E.load.total), nf(E.load.demand), '', String(E.load.kw)]], { size: 2.2, row: Math.min(6.5, 200 / (n + 2)) }); s += viewTitle(AREA.x + 241, AREA.y + 8, '집·가게·공용별 부하') + tb.svg;
  return sheet({ id: 'E-105', no: 'E-105', title: '계량기함·간선 계통도', project, body: s, notes: ['집·가게·공용마다 전력량계와 분전반을 따로 둔다. 공용 전기(계단등·인터폰·펌프·엘리베이터)는 공용 계량기에서 먹인다.', '합계는 각 계약을 그대로 더한 값. 여러 집이 동시에 쓰는 비율은 한전 협의에서 줄어들 수 있다.', '합계가 커지면 한전이 삼상 인입이나 변압기 자리를 요구할 수 있다. 설계 초기에 문의.', '계량기함은 비를 안 맞고 검침·점검이 되는 1층 바깥이나 공용 현관 옆. 대피 통로 폭을 줄이지 않는다.', '가게는 업종이 정해지면 부하를 다시 계산한다. 음식점은 이 값보다 훨씬 크다.', '수도 계량기도 집·가게마다 따로 둔다. 수도사업소 확인.', ELEC] });
}
/** 세대별 목록 → 층별 [{floor, parts}] */
export const perFloor = (d, L) => d.floors.map(f => ({ floor: f, parts: L.filter(x => x.floor === f || x.floor.index === f.index) })).filter(x => x.parts.length);
