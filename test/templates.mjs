// node test/templates.mjs — 평면 견본 자동 검사. 하나라도 어기면 종료코드 1.
import { TEMPLATES, TEMPLATE_RULES } from '../js/data/templates.js';
import { defaultProject, derive, ROOM_TYPES, SYSTEMS, bboxOf, unionRects, polyArea, PYEONG } from '../js/core/model.js';
import { innerRect } from '../js/drawings/plan-parts.js';
import { reviewPlan } from '../js/plan/advice.js';
import { checkStructure } from '../js/engine/structure.js';
import { fixturesOf } from '../js/drawings/sys/fixtures.js';
import { checkRules } from '../js/engine/rules.js';
import { useOf, isComplex } from '../js/data/uses.js';
import { unitsOf, unitSummary } from '../js/core/units.js';
import { flightWidth } from '../js/plan/advice.js';
const STRICT = true; // 여러 집 건물의 법규·구조 결과도 실패로 친다. false 면 참고로만 적는다
const verbose = process.argv.includes('-v'), HAB = ['living', 'kitchen', 'bed', 'master', 'study'], WET = ['bath', 'utility', 'boiler', 'kitchen'], sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
const area = rs => sum(rs, r => r.w * r.h), same = (a, b) => ['x', 'y', 'w', 'h'].every(k => a[k] === b[k]);
export const projectOf = t => ({ ...defaultProject(), house: JSON.parse(JSON.stringify(t.house)) });
/** 두 객체의 키와 값 종류가 같은가 */
function shape(ref, v, path, bad) { for (const k in ref) if (typeof v?.[k] !== typeof ref[k]) bad.push(`스키마 ${path}.${k}`); for (const k in v) if (!(k in ref)) bad.push(`스키마 여분 ${path}.${k}`); }

export function inspect(t) {
  const bad = [], p = projectOf(t), H = p.house, d = derive(p), D = defaultProject().house;
  // 1. 스키마
  shape(D, H, 'house', bad); for (const k of ['roof', 'foundation', 'finishes', 'pos']) shape(D[k], H[k], k, bad); if (!SYSTEMS[H.system]) bad.push('구조 이름');
  H.floors.forEach(f => { shape(D.floors[0], f, f.id, bad); f.rooms.forEach(r => { shape(D.floors[0].rooms[0], r, r.id, bad); if (!ROOM_TYPES[r.type]) bad.push('방 종류 ' + r.type); if (!(r.w > 0 && r.h > 0)) bad.push('방 크기 ' + r.id); }); f.openings.forEach(o => shape(D.floors[0].openings[0], o, o.id, bad)); });
  const ids = H.floors.flatMap(f => [...f.rooms, ...f.openings].map(o => o.id)); if (new Set(ids).size !== ids.length) bad.push('id 중복');
  if (!t.name || !t.desc || !Array.isArray(t.tags)) bad.push('이름·설명·태그');
  d.warnings.forEach(w => bad.push('모델 경고 ' + w.msg));
  d.floors.forEach(f => {
    const say = m => bad.push(`${f.name} ${m}`);
    // 2. 빈틈·겹침: 방 넓이 합 = 합집합 넓이 = 바깥 외곽선 넓이, 외곽선 하나(안에 갇힌 구멍 없음), 한 덩어리
    if (Math.abs(area(f.rooms) - area(f.rects)) > 1) say('방이 겹침'); if (f.loops.length !== 1) say(`외곽선이 ${f.loops.length}개(구멍이나 떨어진 덩어리)`); else if (Math.abs(polyArea(f.loops[0]) - area(f.rooms)) > 1) say('방 사이 빈틈');
    const B = bboxOf(f.rooms); for (const n of unionRects([B], f.rooms)) if (Math.min(n.w, n.h) < 1200) say(`외곽에 못 쓰는 틈 ${n.w}×${n.h}`);
    // 3. 개구부: 벽 안, 벽 두께 자리 남김, 겹침 없음, 천장 아래, 창은 바깥벽
    f.walls.forEach(w => { let end = -1e9;
      for (const o of w.openings) { const side = o.kind === 'open' ? 0 : 60; if (o.off < side - .1 || o.off + o.w > w.len - side + .1) say(`${o.id} ${o.style} 벽 끝에 걸림 (${w.len} 벽, ${o.off}~${o.off + o.w})`);
        if (o.off < end + 100) say(`${o.id} 이웃 개구부와 겹침`); end = o.off + o.w; if (o.sill + o.h > f.ceiling) say(`${o.id} 천장보다 높음`); if (o.kind === 'window' && !w.ext) say(`${o.id} 안쪽 벽 창`); if (o.kind === 'open' && w.ext) say(`${o.id} 바깥벽이 뚫림`);
        if (o.kind === 'window' && f.index && o.sill < 900) say(`${o.id} 2층 창턱 낮음`); } });
    // 창·문이 직각으로 만나는 안쪽 벽에 물리지 않는가
    f.walls.forEach(w => w.openings.forEach(o => { const c = w.dir === 'h' ? o.x : o.y; if (o.kind !== 'open') f.walls.forEach(v => { if (v.dir !== w.dir && w.at >= v.a - 1 && w.at <= v.b + 1 && Math.abs(v.at - c) < o.w / 2 + v.thick / 2 - 1) say(`${o.id} ${o.style}이 옆 벽 두께에 물림`); }); }));
    // 4. 채광 1/10, 환기 1/20: 튼 방끼리 묶지 않고, 거실·침실·서재는 방 하나만으로도 채운다
    f.rooms.forEach(r => { const wins = f.walls.filter(w => w.ext && w.rooms.includes(r.id)).flatMap(w => w.openings.filter(o => o.kind === 'window')), g = sum(wins, o => o.w * o.h / 1e6), v = sum(wins, o => o.w * o.h / 1e6 * (/고정/.test(o.style) ? 0 : /미서기/.test(o.style) ? .5 : 1));
      if (['living', 'bed', 'master', 'study'].includes(r.type) && (g < r.area / 10 || v < r.area / 20)) say(`${r.name} 채광·환기 부족 ${g.toFixed(2)}/${(r.area / 10).toFixed(2)}㎡`); if (r.type === 'kitchen' && !wins.length) say(`${r.name} 창 없음`); });
    // 5. 물 쓰는 방 모임: 가장 가까운 물 쓰는 방까지 3m 안(그 층에 둘 이상일 때)
    const ws = f.rooms.filter(r => WET.includes(r.type)), gap = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
    if (ws.length > 1) ws.forEach(a => { const g = Math.min(...ws.filter(b => b !== a).map(b => gap(a, b))); if (g > 3000) say(`${a.name} 배관 ${g}mm 떨어짐`); });
  });
  // 6. 도달: 바깥 → 현관(신발 벗는 곳)에서 모든 방. 욕실·침실을 지나가야만 닿는 길은 딸린 방(욕실·옷방)만 허용
  const maps = d.floors.map(f => { const g = new Map(f.rooms.map(r => [r.id, new Set()])); f.walls.forEach(w => w.openings.forEach(o => { if (o.kind === 'window') return; const [a, b] = w.rooms; if (a && b) { g.get(a).add(b); g.get(b).add(a); } })); return g; });
  const F0 = d.floors[0], fronts = F0.walls.filter(w => w.ext && w.openings.some(o => o.style === '현관문')).map(w => w.rooms.find(Boolean)), entry = F0.rooms.find(r => r.type === 'entry');
  if (!entry || fronts.length !== 1 || fronts[0] !== entry.id) bad.push('현관문이 현관에 하나 있어야 함');
  const walk = stop => { const seen = new Set(), q = [[0, fronts[0]]]; while (q.length) { const [i, id] = q.pop(), k = i + id; if (!id || seen.has(k)) continue; seen.add(k); const r = d.floors[i].rooms.find(v => v.id === id); if (stop(r)) continue; maps[i].get(id).forEach(n => q.push([i, n])); if (r.type === 'stairs') [i - 1, i + 1].forEach(j => { const s = d.floors[j]?.rooms.find(v => v.type === 'stairs' && same(v, r)); if (s) q.push([j, s.id]); }); } return seen; };
  const all = walk(() => false), open = walk(r => ['bed', 'master', 'bath'].includes(r.type));
  d.floors.forEach((f, i) => f.rooms.forEach(r => { if (ROOM_TYPES[r.type].noArea) return; if (!maps[i].get(r.id).size) bad.push(`${f.name} ${r.name} 문 없음`); if (!all.has(i + r.id)) bad.push(`${f.name} ${r.name} 못 감`); else if (!open.has(i + r.id) && !['bath', 'dress'].includes(r.type)) bad.push(`${f.name} ${r.name}: 침실·욕실을 지나야 함`); }));
  if (!d.floors.some((f, i) => f.rooms.some(r => r.type === 'bath' && open.has(i + r.id)))) bad.push('손님이 쓸 욕실 없음');
  // 7. 2층: 계단 같은 자리, 아래층 윤곽 안, 바깥벽 아래에 벽이 있거나(옥상 쪽) 방 위
  d.floors.slice(1).forEach((f, i) => { const lo = d.floors[i], a = lo.rooms.filter(r => r.type === 'stairs'), b = f.rooms.filter(r => r.type === 'stairs'); if (a.length !== 1 || b.length !== 1 || !same(a[0], b[0])) bad.push(`${f.name} 계단 위치 다름`);
    if (unionRects(f.rects, lo.rects).length) bad.push(`${f.name} 아래층 밖으로 나옴`); f.rooms.filter(r => r.type === 'bath').forEach(r => { if (!lo.rooms.some(q => WET.includes(q.type) && hit(q, r))) bad.push(`${f.name} ${r.name} 아래에 물 쓰는 방 없음`); }); });
  // 8. 견본별 약속
  const R = TEMPLATE_RULES[t.rule], G = d.areas.gross; if (R?.maxArea && (G > R.maxArea || H.roof.overhang >= 1000)) bad.push(`${R.title} 면적·처마 초과 ${G}`); if (t.tags.includes('100㎡ 이하') && G > 100) bad.push('100㎡ 초과');
  if (R?.doorClear) d.floors.forEach(f => { f.walls.forEach(w => w.openings.forEach(o => { if (o.kind !== 'window' && o.w - 80 < R.doorClear) bad.push(`${o.id} 통과폭 부족`); })); f.rooms.filter(r => r.type === 'bath').forEach(r => { const I = innerRect(r, f); if (I.w < R.turn + 700 || I.h < R.turn + 700) bad.push(`${r.name} 회전 자리 부족`); }); f.rooms.filter(r => r.type === 'hall').forEach(r => { const I = innerRect(r, f); if (Math.min(I.w, I.h) < 1200) bad.push('복도 1.2m 미만'); }); });
  const py = Number(/(\d+)평/.exec(t.name)?.[1]); if (py && Math.abs(G / PYEONG - py) > 1) bad.push(`이름 ${py}평인데 ${(G / PYEONG).toFixed(1)}평`);
  const rooms = d.floors.flatMap(f => f.rooms).filter(r => ['bed', 'master', 'study'].includes(r.type)).length, tag = t.tags.map(x => /^방 (\d)/.exec(x)?.[1]).find(Boolean); if (tag && +tag !== rooms) bad.push(`태그 방 ${tag}, 실제 ${rooms}`);
  // 9. 앱 안의 평면 점검·법규 점검에서도 실패·주의 0 (tip 은 따로 보고)
  const rv = reviewPlan(p, d).items; rv.filter(i => i.level !== 'tip').forEach(i => bad.push(`점검 ${i.level} ${i.title}`));
  const zone = { ...p, site: { ...p.site, poly: [[0, 0], [30000, 0], [30000, 30000], [0, 30000]] } }; checkRules(zone, derive(zone)).filter(r => r.status === 'fail').forEach(r => bad.push(`법규 ${r.title} ${r.value}`));
  // 10. 뼈대 어림 판정(목구조 기본 가정)에서 실패 0, 부엌에 싱크·인덕션·냉장고, 집에 샤워 하나 이상(농막 빼고)
  if (t.innerShear) p.ext = { engineering: { st: { innerShear: true } } }; const st = checkStructure(p, d); st.filter(r => r.status === 'fail').forEach(r => bad.push(`구조 ${r.title} ${r.value} / ${r.limit}`));
  const fx = d.floors.flatMap(f => fixturesOf(f)), need = t.rule === 'farmhut' ? ['sink'] : ['sink', 'cook', 'fridge', 'shower', 'wc']; need.forEach(k => { if (!fx.some(x => x.type === k)) bad.push('기구 자리 없음 ' + k); });
  const box = x => 'NS'.includes(x.side) ? { x: x.x - x.w / 2, y: x.y - x.h / 2, w: x.w, h: x.h } : { x: x.x - x.h / 2, y: x.y - x.w / 2, w: x.h, h: x.w }, fs = fx.filter(x => x.side && x.type !== 'boiler');
  fs.forEach((a, i) => fs.slice(i + 1).forEach(b => { if (a.room === b.room && hit(box(a), box(b))) bad.push(`${a.room.name} ${a.name}·${b.name} 겹침`); }));
  return { bad, rough: st.filter(r => r.status === 'warn').map(r => `${r.title} ${r.value}`), tips: rv.filter(i => i.level === 'tip').map(i => i.title), d, p };
}

/** 여러 집 건물 검사: 기하는 단독과 같고, 쓰임은 집·가게마다 본다 */
export function inspectBuilding(t) {
  const bad = [], note = [], p = projectOf(t), H = p.house, d = derive(p), D = defaultProject().house, U = useOf(p), units = unitsOf(d), S = unitSummary(units), at = new Map(units.flatMap(u => u.rooms.map(r => [r.f.index + r.id, u]))), rc = H.system === '철근콘크리트';
  shape(D, H, 'house', bad); for (const k of ['roof', 'foundation', 'finishes', 'pos']) shape(D[k], H[k], k, bad);
  const ids = H.floors.flatMap(f => [...f.rooms, ...f.openings].map(o => o.id)); if (new Set(ids).size !== ids.length) bad.push('id 중복'); if (!t.name || !t.desc || !Array.isArray(t.tags)) bad.push('이름·설명·태그'); d.warnings.forEach(w => bad.push('모델 경고 ' + w.msg));
  // 종류: 집·가게 수, 집으로 쓰는 층수·넓이, 3층부터 철근콘크리트 평지붕
  const within = (v, [a, b]) => v >= a && v <= b; if (!within(S.homes.length, U.homes)) bad.push(`집 ${S.homes.length}채는 ${U.name} 범위 밖`); if (!within(S.shops.length, U.shops)) bad.push(`가게 ${S.shops.length}칸은 ${U.name} 범위 밖`);
  if (U.homeFloors && S.homeFloors > U.homeFloors) bad.push(`집으로 쓰는 층 ${S.homeFloors}`); const homeAll = S.homeArea + S.commonArea * S.homeArea / (S.homeArea + S.shopArea || 1); if (U.homeArea && homeAll >= U.homeArea) bad.push(`집으로 쓰는 넓이 ${homeAll.toFixed(0)}`); if (d.floors.length > 5) bad.push('5층 초과'); if (d.floors.length > 2 && !(rc && H.roof.type === '평지붕')) bad.push('3층부터 철근콘크리트·평지붕'); if (U.common && d.floors.length > 1 && S.homes.length > 1 && !S.commons.length) bad.push('공용 계단 없음');
  d.floors.forEach((f, i) => { const say = m => bad.push(`${f.name} ${m}`);
    if (Math.abs(area(f.rooms) - area(f.rects)) > 1) say('방이 겹침'); if (f.loops.length !== 1) say(`외곽선이 ${f.loops.length}개`); else if (Math.abs(polyArea(f.loops[0]) - area(f.rooms)) > 1) say('방 사이 빈틈');
    f.walls.forEach(w => { let end = -1e9; for (const o of w.openings) { const side = o.kind === 'open' ? 0 : 60; if (o.off < side - .1 || o.off + o.w > w.len - side + .1) say(`${o.id} ${o.style} 벽 끝에 걸림`); if (o.off < end + 100) say(`${o.id} 이웃 개구부와 겹침`); end = o.off + o.w; if (o.sill + o.h > f.ceiling) say(`${o.id} 천장보다 높음`); if (o.kind === 'window' && !w.ext) say(`${o.id} 안쪽 벽 창`); if (o.kind === 'open' && w.ext) say(`${o.id} 바깥벽이 뚫림`); if (o.kind === 'window' && i && o.sill < 900) say(`${o.id} 창턱 낮음`);
      const c = w.dir === 'h' ? o.x : o.y; if (o.kind !== 'open') f.walls.forEach(v => { if (v.dir !== w.dir && w.at >= v.a - 1 && w.at <= v.b + 1 && Math.abs(v.at - c) < o.w / 2 + v.thick / 2 - 1) say(`${o.id} ${o.style}이 옆 벽 두께에 물림`); }); } });
    // 채광: 집의 방 하나하나. 주방은 제 창이 있거나 창 있는 거실과 트여야 한다
    f.rooms.filter(r => at.get(i + r.id)?.kind === 'home').forEach(r => { const wins = q => f.walls.filter(w => w.ext && w.rooms.includes(q)).flatMap(w => w.openings.filter(o => o.kind === 'window')), W = wins(r.id), g = sum(W, o => o.w * o.h / 1e6), v = sum(W, o => o.w * o.h / 1e6 * (/고정/.test(o.style) ? 0 : /미서기/.test(o.style) ? .5 : 1));
      if (['living', 'bed', 'master', 'study'].includes(r.type) && (g < r.area / 10 || v < r.area / 20)) say(`${r.name} 채광·환기 부족`); if (r.type === 'kitchen' && !W.length && !f.walls.some(w => w.rooms.includes(r.id) && w.openings.some(o => o.kind === 'open') && w.rooms.some(q => q && q !== r.id && wins(q).length))) say(`${r.name} 빛 없음`); });
    // 공용: 복도 안쪽 1.2m, 계단 한쪽 1.2m
    f.rooms.forEach(r => { const I = innerRect(r, f); if (r.type === 'core' && Math.min(I.w, I.h) < 1200) say(`${r.name} 폭`); if (r.type === 'stairs' && at.get(i + r.id)?.kind === 'common' && i < d.floors.length - 1 && flightWidth(r, f) < 1200) say(`${r.name} 폭 ${flightWidth(r, f)}`); });
    // 위아래: 계단·엘리베이터 같은 자리. 아래층 밖으로 나오는 것은 1층 필로티(철근콘크리트)만
    const lo = d.floors[i - 1]; if (!lo) return; for (const k of ['stairs', 'lift']) { const a = lo.rooms.filter(r => r.type === k), b = f.rooms.filter(r => r.type === k); if (a.length !== b.length || a.some(r => !b.some(q => same(r, q)))) say((k === 'lift' ? '엘리베이터' : '계단') + ' 자리 다름'); }
    if (unionRects(f.rects, lo.rects).length && !(i === 1 && rc)) say('아래층 밖으로 나옴'); });
  // 길: 바깥 → 공용 → 제 현관. 남의 집·가게는 지나지 않는다
  const door = (f, w) => w.openings.some(o => o.kind !== 'window'), unitOf = (f, id) => at.get(f.index + id), walk = (seeds, ok) => { const seen = new Set(), q = [...seeds]; while (q.length) { const [i, id] = q.pop(), f = d.floors[i], r = f?.rooms.find(v => v.id === id); if (!r || seen.has(i + id) || !ok(unitOf(f, id))) continue; seen.add(i + id); f.walls.forEach(w => { if (w.rooms.includes(id) && door(f, w)) { const to = w.rooms.find(v => v !== id); if (to) q.push([i, to]); } }); if (r.type === 'stairs') [i - 1, i + 1].forEach(j => { const s = d.floors[j]?.rooms.find(v => v.type === 'stairs' && same(v, r)); if (s) q.push([j, s.id]); }); } return seen; };
  const F0 = d.floors[0], outs = F0.walls.filter(w => w.ext && door(F0, w)).map(w => [0, w.rooms.find(Boolean)]); for (const c of S.commons) { const s = walk(outs, u => u === c); c.rooms.filter(r => r.type !== 'lift').forEach(r => { if (!s.has(r.f.index + r.id)) bad.push(`${r.f.name} ${r.name} 바깥에서 못 감`); }); }
  for (const u of [...S.homes, ...S.shops]) { const s = walk(outs, v => v === u || v?.kind === 'common'), T = k => u.rooms.filter(r => r.type === k), miss = u.rooms.filter(r => !s.has(r.f.index + r.id)); if (miss.length) bad.push(`${u.name} ${miss[0].name} 등 ${miss.length}곳 못 감`);
    if (u.kind === 'shop') { if (!u.baths && !S.commons.some(c => c.rooms.some(r => r.type === 'bath' && u.floors.includes(r.f.index)))) bad.push(`${u.name} 화장실 없음`); continue; }
    for (const [k, n] of [['kitchen', '주방'], ['bath', '욕실'], ['entry', '현관']]) if (!T(k).length) bad.push(`${u.name} ${n} 없음`);
    if (!u.rooms.some(r => ['utility', 'boiler'].includes(r.type) && r.f.walls.some(w => w.ext && w.rooms.includes(r.id)))) bad.push(`${u.name} 바깥벽 보일러 자리 없음`);
    const en = T('entry')[0]; if (en && !en.f.walls.some(w => w.rooms.includes(en.id) && w.openings.some(o => o.style === '현관문'))) bad.push(`${u.name} 현관에 현관문 없음`);
    const mine = new Set(u.rooms.map(r => r.f.index + r.id)), fx = u.floors.flatMap(i => fixturesOf(d.floors[i], d).filter(x => mine.has(i + x.room.id))); for (const k of ['sink', 'cook', 'fridge', 'shower', 'wc']) if (!fx.some(x => x.type === k)) bad.push(`${u.name} 기구 자리 없음 ${k}`); }
  const py = Number(/(\d+)평/.exec(t.name)?.[1]); if (py && Math.abs(d.areas.gross / PYEONG - py) > 1) bad.push(`이름 ${py}평인데 ${(d.areas.gross / PYEONG).toFixed(1)}평`);
  const rv = reviewPlan(p, d).items; rv.filter(i => i.level !== 'tip').forEach(i => bad.push(`점검 ${i.level} ${i.title}`));
  const zone = { ...p, site: { ...p.site, zone: '제2종일반주거지역', sewer: '공공하수도', roads: [{ edge: 0, width: 6000 }] } }, out = STRICT ? bad : note; checkRules(zone, derive(zone)).filter(r => r.status === 'fail').forEach(r => out.push(`법규 ${r.title} ${r.value}`));
  if (t.innerShear) p.ext = { engineering: { st: { innerShear: true } } }; const st = checkStructure(p, d); st.filter(r => r.status === 'fail').forEach(r => out.push(`구조 ${r.title} ${r.value} / ${r.limit}`));
  return { bad, note, rough: st.filter(r => r.status === 'warn').map(r => `${r.title} ${r.value}`), tips: rv.filter(i => i.level === 'tip').map(i => i.title), d, p };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  let n = 0, soft = 0; if (TEMPLATES.length < 12) { console.log('견본 12개 미만'); n++; } if (new Set(TEMPLATES.map(t => t.id)).size !== TEMPLATES.length) { console.log('견본 id 중복'); n++; }
  for (const t of TEMPLATES) { const { bad, tips, rough, d, note = [] } = isComplex(t) ? inspectBuilding(t) : inspect(t); soft += note.length; n += bad.length; console.log(`${bad.length ? '실패' : '통과'} ${t.id} ${t.name} ${d.areas.gross.toFixed(2)}㎡ ${(d.areas.gross / PYEONG).toFixed(1)}평`); bad.forEach(b => console.log('   x', b)); note.forEach(b => console.log('   ?', b)); if (verbose) { tips.forEach(b => console.log('   -', b)); rough.forEach(b => console.log('   ~ 구조', b)); } }
  // 검사기 자체 확인: 일부러 망가뜨리면 잡아야 한다
  const broken = [['창 지우기', h => { h.floors[0].openings = h.floors[0].openings.filter(o => o.kind !== 'window'); }], ['문 지우기', h => { h.floors[0].openings = h.floors[0].openings.filter(o => o.style !== '미닫이문'); }], ['방 밀기', h => { h.floors[0].rooms[0].x -= 300; }], ['방 빼기', h => { h.floors[0].rooms.splice(3, 1); }], ['창 겹치기', h => { const w = h.floors[0].openings.find(o => o.kind === 'window'); h.floors[0].openings.push({ ...w, id: 'zz' }); }]];
  const many = [['집 현관문 지우기', h => { h.floors[1].openings = h.floors[1].openings.filter(o => o.style !== '현관문'); }], ['주방 지우기', h => { h.floors[1].rooms.find(r => r.type === 'kitchen').type = 'hall'; }], ['계단 밀기', h => { h.floors[2].rooms.find(r => r.type === 'stairs').x += 300; }], ['종류 틀리기', h => { h.use = 'house'; h.use = 'shop'; }], ['엘리베이터 빼기', h => { h.floors[2].rooms = h.floors[2].rooms.filter(r => r.type !== 'lift'); }], ['창 지우기', h => { h.floors[3].openings = h.floors[3].openings.filter(o => o.kind !== 'window'); }]];
  const tower = TEMPLATES.find(t => t.id === 'shopvilla5'); for (const [name, fn] of many) { const t = JSON.parse(JSON.stringify(tower)); fn(t.house); if (!inspectBuilding(t).bad.length) { n++; console.log('건물 검사기가 못 잡음:', name); } }
  if (soft) console.log(`법규·구조 참고 ${soft}개(STRICT 를 켜면 실패로 센다)`);
  const base = TEMPLATES.find(t => t.id === 'couple20'); for (const [name, fn] of broken) { const t = JSON.parse(JSON.stringify(base)); fn(t.house); if (!inspect(t).bad.length) { n++; console.log('검사기가 못 잡음:', name); } }
  console.log(n ? `문제 ${n}개` : `견본 ${TEMPLATES.length}개 전부 통과`); process.exit(n ? 1 : 0);
}
