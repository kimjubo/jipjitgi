// S-104 필로티 기둥·보 구조 평면도. 기둥 자리는 core/units.js pilotiOf, 크기는 대표값(구조계산 아님).
import { LW, AREA, line, rect, text, sheet, viewTitle, table, dimChain } from '../frame.js';
import { fit, PLAN_BOX, underlay, corner, legend, nf } from './base.js';
import { bld, POST, BEAM } from '../units.js';
import { members } from '../../engine/structure.js';

/** 보 중심선: 필로티 칸막이 줄마다 가로·세로 → [{dir:'h|v', at, a, b}] 겹치는 줄은 하나로 */
export function pilotiBeams(B) {
  const raw = []; for (const r of B.piloti.rects) { const nx = Math.max(1, Math.ceil(r.w / 6500)), ny = Math.max(1, Math.ceil(r.h / 6500)); for (let i = 0; i <= nx; i++) raw.push({ dir: 'v', at: r.x + r.w * i / nx, a: r.y, b: r.y + r.h }); for (let j = 0; j <= ny; j++) raw.push({ dir: 'h', at: r.y + r.h * j / ny, a: r.x, b: r.x + r.w }); }
  const out = []; for (const q of raw.sort((a, b) => a.dir.localeCompare(b.dir) || a.at - b.at || a.a - b.a)) { const l = out.find(o => o.dir === q.dir && Math.abs(o.at - q.at) < 400 && q.a <= o.b + 300 && q.b >= o.a - 300); if (l) { l.a = Math.min(l.a, q.a); l.b = Math.max(l.b, q.b); } else out.push({ ...q }); }
  return out.filter(q => q.b - q.a > 1200);
}
export function pilotiSheet(project, d) {
  const B = bld(project, d); if (!B.posts.length) return []; const f = d.floors[0], rs = [...d.floors[1].rects, ...f.rects], x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y)), X = Math.max(...rs.map(r => r.x + r.w)), Y = Math.max(...rs.map(r => r.y + r.h)), M = members(project, d).piloti, C0 = M?.size || POST, F = M?.foot || 1500, t = fit({ x: x - 900, y: y - 900, w: X - x + 1800, h: Y - y + 1800 }, { ...PLAN_BOX, h: 166 }); let s = '';
  for (const r of d.floors[1].rects) s += rect(t.X(r.x), t.Y(r.y), t.L(r.w), t.L(r.h), { fill: '#f6f6f3', stroke: 'none' });
  const beams = pilotiBeams(B), bw = 400; beams.forEach((q, i) => { const h = q.dir === 'h', w = t.L(bw); s += h ? rect(t.X(q.a), t.Y(q.at) - w / 2, t.L(q.b - q.a), w, { w: LW.main, fill: '#dcdcd8' }) : rect(t.X(q.at) - w / 2, t.Y(q.a), w, t.L(q.b - q.a), { w: LW.main, fill: '#dcdcd8' }); q.no = 'PG' + (i + 1); });
  s += underlay(f, t, { noSwing: true, fill: '#8b8b87', line: '#777' });
  B.posts.forEach(([a, b], i) => { s += rect(t.X(a - F / 2), t.Y(b - F / 2), t.L(F), t.L(F), { w: LW.thin, dash: 'hidden' }) + rect(t.X(a - POST / 2), t.Y(b - POST / 2), t.L(POST), t.L(POST), { w: LW.cut, fill: '#444' }) + text(t.X(a) + t.L(POST / 2) + 1, t.Y(b) - t.L(POST / 2) - 1, 'C' + (i + 1), { size: 2.5, bold: true, anchor: 'start', bg: true }); });
  beams.forEach(q => { const m = (q.a + q.b) / 2 + (q.b - q.a) * .17; s += q.dir === 'h' ? text(t.X(m), t.Y(q.at), q.no, { size: 2.2, mid: true, bg: true }) : text(t.X(q.at), t.Y(m), q.no, { size: 2.2, mid: true, rot: -90, bg: true }); });
  for (const r of f.rooms) s += text(t.X(r.x + r.w / 2), t.Y(r.y + r.h / 2), r.name, { size: 2.2, mid: true, bg: true, fill: '#555' });
  const u = a => [...new Set(a.map(v => Math.round(v)))], xs = u([x, X, ...B.posts.map(p => p[0])]), ys = u([y, Y, ...B.posts.map(p => p[1])]); s += dimChain('h', xs.map(t.X), t.Y(y - 900) - 1, null, { k: t.k }) + dimChain('v', ys.map(t.Y), t.X(x - 900) - 1, null, { k: t.k });
  const H = d.floors[1].z0, span = Math.max(...beams.map(q => { const ps = B.posts.map(p => q.dir === 'h' ? [p[1], p[0]] : p).filter(p => Math.abs(p[0] - q.at) < 400).map(p => p[1]).concat(q.a, q.b).sort((a, b) => a - b); return Math.max(...ps.slice(1).map((v, i) => v - ps[i])); }));
  const tb = table(AREA.x + 150, AREA.y + 212, [{ w: 22, label: '부재', align: 'middle' }, { w: 34, label: '크기(대표값)', align: 'middle' }, { w: 108, label: '철근(예)' }], [[`C1~C${B.posts.length}`, `${nf(C0)}×${nf(C0)}`, '주근 12-D22, 띠철근 D10@150. 위·아래 끝 1/6 구간은 @100'], [`PG1~PG${beams.length}`, `${bw}×${BEAM}`, '위 4-D22, 아래 4-D22, 늑근 D10@150(양 끝 @100)'], ['독립기초', `${nf(F)}×${nf(F)}×600`, `아래 D16@150 가로세로, 바닥 GL-${nf(project.house.foundation.depth)}, 기초보로 잇는다`]], { size: 2.2, row: 6 });
  s += tb.svg + legend(AREA.x + 3, AREA.y + 212, [[(a, e) => rect(a - 1.6, e - 1.6, 3.2, 3.2, { fill: '#444', w: LW.main }), '필로티 기둥'], [(a, e) => rect(a - 4, e - 1.2, 8, 2.4, { fill: '#dcdcd8', w: LW.main }), '2층 바닥 밑 보'], [(a, e) => rect(a - 2.4, e - 2, 4.8, 4, { w: LW.thin, dash: 'hidden' }), '독립기초 바깥선'], [(a, e) => rect(a - 4, e - 1.2, 8, 2.4, { fill: '#8b8b87', stroke: 'none' }), '1층 벽(코어)']], { cols: 2, w: 66 });
  s += corner(t, project) + viewTitle(AREA.x + AREA.w / 2, AREA.y + 200, '필로티 기둥·보 구조 평면도', t.scale);
  const sys = project.house.system;
  return [sheet({ id: 'S-104', no: 'S-104', title: '필로티 구조 평면도', scale: t.scale, project, body: s, notes: ['구조계산이 아닌 대표값. 크기·간격·철근은 구조기술사 확인(구조도)이 먼저다.', '필로티는 1층만 약해서 지진에 가장 위험한 구조다. 착공 전 구조기술사의 구조계산과 필로티 기둥 상세 확인을 꼭 받는다.', ...(C0 > POST ? [`그림의 기둥은 ${POST} 네모로 그렸다. 무게 어림으로는 ${C0}이 필요하니 주차 칸 폭을 다시 본다.`] : []), `기둥 높이는 GL부터 2층 바닥 밑 보까지 약 ${nf(H - 350 - BEAM)}. 기둥 사이 가장 먼 거리 ${nf(span)}${span > 7000 ? '(길다. 기둥 추가 검토)' : ''}.`, '기둥 띠철근은 135도 갈고리로 걸고 위·아래 끝에 촘촘히. 안에 빗물관을 묻지 않는다.', '한쪽으로 치우친 계단실(코어)은 건물이 비틀린다. 반대쪽에 벽이나 기둥을 더하는 안을 검토.', '보 아래 천장 마감은 불에 안 타는 재료, 지진에 안 떨어지게 매단다.', '차가 기둥을 들이받지 않게 모서리 보호대와 바퀴 멈춤턱을 둔다.', ...(sys === '철근콘크리트' ? [] : [`건물 구조가 ${sys}라도 필로티 층은 철근콘크리트나 철골로 따로 설계해야 한다.`])] })];
}
