// 구조 부재 크기와 골조 배치 계산. 장선·서까래·헤더 크기와 간격은 engine/structure.js members() 하나만 따른다. 경간표를 여기 또 만들지 않는다.
// 서까래 최소 2x10(단열재 두께)은 물량표(engine/boq/shell.js)와 같다. 전부 예비값이고 구조계산이 아니다.
import { roomOf } from './base.js';
import { floorStack, stackT, isFrame, sysOf } from '../details/common.js';
import { members, engOpts } from '../../engine/structure.js';

/** 장선·서까래·스터드 간격. 구조 화면에서 고른 값 */
export const pitchOf = p => engOpts(p).spacing;
const SIZE = ['2x6', '2x8', '2x10', '2x12'], DEPTH = { '2x6': 140, '2x8': 184, '2x10': 235, '2x12': 286 }, big = (a, b) => SIZE.indexOf(a) > SIZE.indexOf(b) ? a : b;
const memo = new WeakMap(); // 도면 한 벌에서 여러 번 부르므로 derive 결과마다 한 번만 계산. 가정값이 바뀌면 다시
export function membersOf(p, d) { const k = JSON.stringify([p.ext?.engineering?.st, p.site?.climate, p.meta?.address]), c = memo.get(d); if (c?.k === k) return c.M; const M = members(p, d); memo.set(d, { k, M }); return M; }
/** 개구부 위 헤더(문·창 위에서 무게를 옆으로 넘기는 보) → {s 규격, h 높이, big 계산 필요, jack 한쪽 받침 기둥 수} */
export function header(p, d, f, o) {
  const sys = sysOf(p), w = o.w, jack = w > 1800 ? 2 : 1;
  if (sys === '철근콘크리트') return { s: w > 2700 ? '보 200×500, D16 4+D10@150(계산)' : '위 2-D16', h: w > 2700 ? 500 : 300, big: w > 2700, jack };
  if (sys === '조적') return { s: w > 1800 ? '인방 190×300(계산)' : '인방 190×190, 4-D13', h: w > 1800 ? 300 : 190, big: w > 1800, jack };
  const H = membersOf(p, d).header.find(h => h.floor === f.index && h.id === o.id), hard = !H || H.lvl || !H.ok || w > 2700;
  if (sys === '경량철골') return hard ? { s: 'H형강 보(구조계산)', h: 200, big: true, jack } : { s: 'C200×1.6T 2겹', h: 200, jack };
  return !H || !H.ok ? { s: '규격재 부족. 보 구조계산', h: H?.d || 286, big: true, jack: Math.max(jack, H?.jack || 1) } : { s: H.size + (hard ? '(계산)' : ''), h: H.d, big: hard, jack: Math.max(jack, H.jack) };
}
/** 장선. kind 'floor' 윗층 바닥 | 'flat' 평지붕 | 'roof' 천장. 한 종류는 집 전체를 가장 큰 규격으로 맞춘다. S=그 방의 members 결과(있으면 그 방만 판정) */
export function joist(p, d, kind, S) {
  const l = membersOf(p, d).spans.filter(s => s.kind === kind), size = l.reduce((a, s) => big(s.size, a), '2x6'), bad = S ? !S.fits : l.some(s => !s.fits), span = Math.max(0, ...l.map(s => s.span));
  if (sysOf(p) === '경량철골') return kind === 'roof' ? { s: 'C140×1.0T', mm: 140, big: SIZE.indexOf(size) > 1, span } : { s: 'C235×1.6T', mm: 235, big: bad, span };
  return { s: size + (bad ? '+중간보' : ''), mm: DEPTH[size], big: bad, span };
}
export function rafter(p, d) {
  const R = membersOf(p, d).rafter, size = big(R?.size || '2x10', '2x10'), bad = !!R && !R.fits, span = R?.span || 0;
  return sysOf(p) === '경량철골' ? { s: 'C200×1.6T', mm: 200, big: bad, span } : { s: size + (bad ? '+중간보' : ''), mm: DEPTH[size], big: bad, span, how: R?.how };
}
/** 지붕 뼈대(구조도 S-103, 단면 A-40x, 상세 D-104가 같이 쓴다) → {span, rafter:{s,mm}, flat:{s,mm}} */
export function roofFrame(p, d) {
  if (!isFrame(sysOf(p))) return { span: 0, rafter: { s: '슬래브 200', mm: 200 }, flat: { s: '슬래브 200', mm: 200 } };
  const r = rafter(p, d); return { span: r.span, rafter: r, flat: joist(p, d, 'flat') };
}

const inR = (rs, x, y) => rs.some(r => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
/** 한 방향 선(위치 at)을 직사각형 집합으로 자른 구간. dir 'v'=남북선(at=x) */
export function cut(rects, dir, at) {
  const v = dir === 'v', iv = rects.filter(r => v ? at > r.x && at < r.x + r.w : at > r.y && at < r.y + r.h).map(r => v ? [r.y, r.y + r.h] : [r.x, r.x + r.w]).sort((a, b) => a[0] - b[0]), out = [];
  for (const [a, b] of iv) { const l = out[out.length - 1]; if (l && a <= l[1] + 1) l[1] = Math.max(l[1], b); else out.push([a, b]); }
  return out;
}
/** 층 i 천장의 골조. 방마다 짧은 쪽으로 장선을 건다 → {next, bays:[{room,dir:'h|v'(장선 방향),span,kind}], holes, bearing:Set(벽 id)} */
export function framing(d, i, roofType, sys) {
  const rc = sys === '철근콘크리트', brick = sys === '조적'; // RC는 안쪽 벽도 슬래브를 받치고, 0.5B 벽돌 칸막이는 못 받친다
  const f = d.floors[i], nx = d.floors[i + 1]?.rooms.length ? d.floors[i + 1] : null, bays = [], holes = [], bearing = new Set(f.walls.filter(w => w.ext).map(w => w.id));
  if (nx) holes.push(...nx.rooms.filter(r => r.type === 'stairs' || r.type === 'lift' || r.type === 'void'));
  for (const r of f.rooms) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, under = nx && inR(nx.rects, cx, cy), dir = r.w < r.h ? 'h' : 'v', span = Math.min(r.w, r.h);
    if (!rc && !under && !nx && (roofType === '외쪽' || roofType === '평지붕')) continue; // 천장 장선 없이 지붕틀이 바로 얹힘
    bays.push({ room: r, dir, span, kind: under ? 'floor' : nx ? 'flat' : 'ceil' });
    if (!brick) for (const w of f.walls) if (w.rooms.includes(r.id) && (rc || w.dir === (dir === 'h' ? 'v' : 'h'))) bearing.add(w.id);
  }
  return { f, next: nx, bays, holes, bearing };
}
/** 벽 하나의 앵커볼트 자리: 양 끝 300, 그 사이 1,200 이하. 문 자리는 뺀다. 기초 평면도 S-101과 물량표가 같이 쓴다 */
export function anchorsOf(w) {
  const n = Math.max(1, Math.ceil((w.len - 600) / 1200)), ds = w.openings.filter(o => o.kind !== 'window'), out = [];
  for (let i = 0; i <= n; i++) { const u = w.a + 300 + (w.len - 600) * i / n; if (!ds.some(o => Math.abs((w.dir === 'h' ? o.x : o.y) - u) < o.w / 2 + 50)) out.push(u); }
  return out;
}
export const anchorCount = (p, d) => { const S = framing(d, 0, p.house.roof.type, sysOf(p)).bearing; return d.floors[0].walls.filter(w => w.ext || S.has(w.id)).reduce((s, w) => s + anchorsOf(w).length, 0); };
/** 외벽을 한 면씩 이어 붙인다 → [{face,dir,at,a,b,len,openings,walls}] */
export function extRuns(f) {
  const out = []; for (const w of f.walls.filter(w => w.ext).sort((a, b) => a.a - b.a)) { const l = out.find(q => q.dir === w.dir && q.at === w.at && q.face === w.face && Math.abs(q.b - w.a) < 1); if (l) { l.b = w.b; l.openings.push(...w.openings); l.joints.push(w.a); l.rooms.push(...w.rooms.filter(Boolean)); } else out.push({ dir: w.dir, at: w.at, face: w.face, a: w.a, b: w.b, openings: [...w.openings], joints: [], rooms: w.rooms.filter(Boolean) }); }
  const ord = { S: 0, N: 1, E: 2, W: 3 }; out.forEach(r => { r.len = r.b - r.a; }); return out.sort((a, b) => ord[a.face] - ord[b.face] || a.at - b.at || a.a - b.a);
}
/** 무거운 슬래브가 받침 없이 건너는 짧은 쪽 길이. 조적은 칸막이가 못 받치므로 외벽 사이 전체 */
export const slabSpan = (sys, f) => sys === '조적' ? Math.min(f.bbox.w, f.bbox.h) : Math.max(...f.rooms.map(r => Math.min(r.w, r.h)));
/** 벽 골조 높이: base=마감바닥 아래로 더 내려간 만큼, H=밑깔도리 밑면~위깔도리 윗면 */
export function wallH(project, d, i) {
  const sys = sysOf(project), f = d.floors[i], nx = d.floors[i + 1]?.rooms.length, st = stackT(floorStack(sys, i === 0)), fr = isFrame(sys), base = i && fr ? st - 18 : st;
  const H = fr ? f.height + base - (nx ? stackT(floorStack(sys, false)) + joist(project, d, 'floor').mm : 0) : f.height + base - (nx ? stackT(floorStack(sys, false)) : 0) - 210; return { base, H, fr, sys };
}
/** 1층 기초 윗면(콘크리트) 높이 GL 기준 */
export const slabTop = p => p.house.foundation.height - stackT(floorStack(sysOf(p), true, p.house.finishes.floor));
export { roomOf, isFrame, sysOf };
