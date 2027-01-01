// 전기 자동 배치와 회로 계산. 그리기는 ../mep.js. 단위 실제 mm, VA.
import { inner, openingsOf, mainDoor, latchPoint, wallSpot } from './base.js';
import { allFixtures } from './fixtures.js';
import { subsOf, byFloor, isBase } from './split.js';
import { LIFT, liftOf } from '../../engine/lift.js';

const WPM = { living: 8, kitchen: 8, master: 6, bed: 6, study: 8, bath: 6, hall: 5, entry: 5, dress: 6, utility: 5, storage: 4, boiler: 4, stairs: 5, etc: 6, shop: 14, office: 11, core: 5 }; // LED 조명 밀도 W/㎡ 어림값

/** 전기 배치 모델. {floors:[{floor, lights, switches, outlets, weak, panel, tel}], circuits, load} */
export function elecModel(project, d) {
  const subs = subsOf(d); if (subs) { // 집·가게·공용마다 분전반과 회로를 따로
    const L = subs.map(s => ({ unit: s.unit, ...elecModel(project, s) })), floors = byFloor(d, L.map(e => e.floors.map(m => ({ ...m, unit: e.unit })))).map(({ floor, parts }) => { const all = k => parts.flatMap(m => m[k]); return { floor, parts, fixtures: all('fixtures'), lights: all('lights'), switches: all('switches'), outlets: all('outlets'), weak: all('weak'), panel: null, tel: null, panels: parts.filter(m => m.panel).map(m => ({ ...m.panel, unit: m.unit })), tels: parts.filter(m => m.tel).map(m => ({ ...m.tel, unit: m.unit })) }; });
    return { floors, units: L, circuits: L.flatMap(e => e.circuits), load: { total: sum(L, e => e.load.total), demand: sum(L, e => e.load.demand), kw: sum(L, e => e.load.kw) } }; }
  const U = d.unit, fx = allFixtures(d), out = [];
  for (const { floor, list } of fx) {
    const m = { floor, fixtures: list, lights: [], switches: [], outlets: [], weak: [], panel: null, tel: null }, taken = [];
    const L = (room, kind, x, y, W, o = {}) => m.lights.push({ room, kind, x, y, W, ...o });
    for (const r of floor.rooms) {
      if (r.type === 'void' || r.type === 'lift') continue; const b = inner(floor, r), cx = b.x + b.w / 2, cy = b.y + b.h / 2, A = b.w * b.h / 1e6, W = Math.max(10, Math.ceil(A * (WPM[r.type] || 6) / 5) * 5);
      const long = Math.max(b.w, b.h), hz = b.w >= b.h;
      if (r.type === 'hall' || r.type === 'stairs') { const n = Math.max(1, Math.round(long / 1800)); for (let i = 0; i < n; i++) { const v = (i + .5) / n; L(r, 'down', hz ? b.x + b.w * v : cx, hz ? cy : b.y + b.h * v, Math.max(8, Math.round(W / n))); } }
      else if (r.type === 'entry' || r.type === 'core') L(r, 'sensor', cx, cy, W);
      else if (r.type === 'shop' || r.type === 'office') { const nx = Math.max(1, Math.round(b.w / 2400)), ny = Math.max(1, Math.round(b.h / 2400)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) L(r, 'down', b.x + b.w * (i + .5) / nx, b.y + b.h * (j + .5) / ny, Math.max(12, Math.round(W / nx / ny))); }
      else if (r.type === 'bath') { L(r, 'wet', cx, cy, W); const bs = list.find(q => q.room === r && q.type === 'basin'); if (bs) L(r, 'wall', bs.x - bs.n[0] * bs.h * .4, bs.y - bs.n[1] * bs.h * .4, 10, { g: 1 }); }
      else { L(r, r.type === 'utility' || r.type === 'boiler' ? 'wet' : 'main', cx, cy, W);
        if (r.type === 'living' && A > 12) for (const [u, v] of [[.16, .16], [.84, .16], [.16, .84], [.84, .84]]) L(r, 'down', b.x + b.w * u, b.y + b.h * v, 8, { g: 1 });
        const sk = r.type === 'kitchen' && list.find(q => q.room === r && q.type === 'sink'); if (sk) L(r, 'wall', sk.x + sk.n[0] * 250, sk.y + sk.n[1] * 250, 15, { g: 1 }); }
    }
    // 현관 밖 외등
    for (const r of floor.rooms) for (const q of openingsOf(floor, r)) if (q.w.ext && q.o.kind === 'door') { const s = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[q.side]; L(r, 'out', q.c[0] + s[0] * 330, q.c[1] + s[1] * 330, 10, { g: 1, outdoor: true }); }
    if (U && U.kind !== 'home') for (const r of floor.rooms) if (['core', 'stairs', 'shop', 'office'].includes(r.type)) { const b = inner(floor, r); m.lights.push({ room: r, kind: 'em', x: b.x + b.w * .78, y: b.y + b.h * .3, W: 3, g: 0, em: true }); } // 비상등: 정전되면 켜진다
    // 스위치: 문 손잡이 쪽, 욕실은 문 밖
    for (const r of floor.rooms) {
      const ls = m.lights.filter(l => l.room === r && !l.em); if (!ls.length || r.type === 'void') continue; const gangs = new Set(ls.map(l => l.g || 0)).size + (r.type === 'bath' ? 1 : 0), dr = mainDoor(floor, r), at = dr ? latchPoint(floor, dr) : [r.x + r.w / 2, r.y];
      const wet = r.type === 'bath' && dr?.other, host = wet ? dr.other : r, s = wallSpot(floor, host, at, taken, { win: 'none', clear: 90, gap: 230 });
      const sw = { ...s, room: host, of: r, gangs, way3: r.type === 'stairs', fan: r.type === 'bath' }; m.switches.push(sw); ls.forEach(l => { l.sw = sw; });
    }
    // 콘센트
    const O = (room, target, o = {}) => { const s = wallSpot(floor, room, target, taken, { win: 'low', gap: 260, ...o.find }); m.outlets.push({ ...s, room, kind: 'g', gang: 2, h: 300, va: 180, ...o }); };
    for (const r of floor.rooms) {
      const b = inner(floor, r), A = b.w * b.h / 1e6, P = [[b.x, b.y], [b.x + b.w, b.y + b.h], [b.x + b.w, b.y], [b.x, b.y + b.h]], fs = list.filter(q => q.room === r), has = t => fs.find(q => q.type === t);
      const inset = p => [p[0] + Math.sign(b.x + b.w / 2 - p[0]) * 450, p[1]];
      if (['living', 'master', 'bed', 'study', 'etc'].includes(r.type)) {
        const n = Math.min(4, Math.max(2, Math.ceil(A / 4))); for (let i = 0; i < n; i++) O(r, inset(P[i]));
        if (r.type === 'living') O(r, [b.x, b.y + b.h / 2], { gang: 4, name: 'TV', va: 300, h: 300 });
        if (r.type === 'living' || r.type === 'master') O(r, [b.x + b.w, b.y + b.h], { kind: 'd', gang: 1, h: 2100, va: r.type === 'living' ? 2000 : 1000, name: '에어컨', ded: '에어컨 ' + r.name });
      }
      if (r.type === 'shop' || r.type === 'office') { const n = Math.min(r.type === 'office' ? 12 : 8, Math.max(3, Math.ceil(A / (r.type === 'office' ? 5 : 8)))); for (let i = 0; i < n; i++) { const u = (i + .5) / n * 2 * (b.w + b.h), q = u < b.w ? [b.x + u, b.y] : u < b.w + b.h ? [b.x + b.w, b.y + u - b.w] : u < 2 * b.w + b.h ? [b.x + 2 * b.w + b.h - u, b.y + b.h] : [b.x, b.y + 2 * (b.w + b.h) - u]; O(r, q); }
        O(r, [b.x + b.w, b.y], { kind: 'd', gang: 1, h: 2100, va: Math.max(2000, Math.round(A * 120 / 100) * 100), name: '냉난방기', ded: '냉난방기 ' + r.name }); if (r.type === 'shop') { O(r, [b.x, b.y], { h: 800, va: 1000, name: '카운터', ded: '카운터·계산기' }); if (!floor.index) O(r, [b.x + b.w / 2, b.y + b.h], { kind: 'd', gang: 1, h: 2800, va: 500, name: '간판', ded: '간판' }); } const sk = has('sink'); if (sk) O(r, [sk.x, sk.y], { kind: 'w', h: 1100, name: '온수기', va: 2000, ded: '전기온수기', find: { sides: [sk.side], win: 'any' } }); }
      if (r.type === 'core') O(r, [b.x + b.w / 2, b.y + b.h], { h: 300, va: 150, name: '청소용' });
      if (['hall', 'dress', 'entry', 'storage', 'stairs'].includes(r.type)) O(r, [b.x + b.w / 2, b.y + b.h], { h: 300, va: 150 });
      if (r.type === 'kitchen') { const sk = has('sink'), sd = sk && { sides: [sk.side], win: 'any' };
        if (sk) { const h = sk.side === 'N' || sk.side === 'S', p = v => h ? [sk.x + v, sk.y] : [sk.x, sk.y + v]; O(r, p(-700), { h: 1100, name: '조리대', va: 1000, ded: '주방 조리대', find: sd }); O(r, p(700), { h: 1100, va: 1000, ded: '주방 조리대', find: sd }); O(r, p(350), { h: 500, name: '식기세척기', va: 1800, gang: 1, ded: '식기세척기', find: sd }); }
        const ck = has('cook'), fr = has('fridge'); if (ck) O(r, [ck.x, ck.y], { kind: 'd', gang: 1, h: 500, name: '인덕션', va: 6800, ded: '인덕션', find: { sides: [ck.side], win: 'any' } }); if (fr) O(r, [fr.x, fr.y], { gang: 2, h: 300, name: '냉장고', va: 500, ded: '냉장고', find: { sides: [fr.side], win: 'any' } });
        O(r, [b.x + b.w / 2, b.y + b.h]); }
      if (r.type === 'bath') { const bs = has('basin'), wc = has('wc'); if (bs) O(r, [bs.x, bs.y], { kind: 'w', h: 1200, name: '드라이어', va: 1200, ded: '욕실', find: { sides: [bs.side], win: 'any' } }); if (wc) O(r, [wc.x, wc.y], { kind: 'w', gang: 1, h: 500, name: '비데', va: 1000, ded: '욕실', find: { sides: [wc.side], win: 'any', gap: 200 } }); }
      const ws = has('wash'), bo = has('boiler'); if (ws) O(r, [ws.x, ws.y], { kind: 'w', h: 1100, name: '세탁·건조', va: 2200, ded: '세탁·건조', find: { sides: [ws.side], win: 'any' } }); if (bo) O(r, [bo.x, bo.y], { gang: 1, h: 1500, name: '보일러', va: 200, ded: '보일러·환기', find: { sides: bo.side ? [bo.side] : undefined, win: 'any' } });
      if (r.type === 'utility' && !ws) O(r, P[0], { kind: 'w', h: 1100 });
    }
    // 외부 방수 콘센트: 거실(없으면 첫 방) 외벽
    const lr = floor.rooms.find(r => r.type === 'living') || floor.rooms[0]; if (!floor.index && U?.kind !== 'common') { const ew = floor.walls.filter(w => w.ext && w.rooms.includes(lr.id)).sort((a, b) => b.len - a.len)[0]; if (ew) { const side = ew.face, s = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[side], ok = v => !ew.openings.some(q => Math.abs((ew.dir === 'h' ? q.x : q.y) - v) < q.w / 2 + 250), us = Array.from({ length: Math.max(1, Math.floor((ew.len - 1000) / 100)) }, (_, i) => ew.b - 500 - i * 100), u = us.find(ok) ?? ew.b - 300, T = ew.thick / 2; m.outlets.push({ x: ew.dir === 'h' ? u : ew.at + s[0] * T, y: ew.dir === 'h' ? ew.at + s[1] * T : u, n: s, side, room: lr, kind: 'w', gang: 2, h: 600, va: 1000, name: '외부', ded: '외부', outdoor: true }); } }
    // 분전반: 현관→복도→계단 벽, 옆에 통신단자함
    const pr = (U && U.kind !== 'home' && (floor.rooms.find(r => r.type === 'core') || floor.rooms.find(r => ['storage', 'shop', 'office'].includes(r.type)))) || ['entry', 'hall', 'stairs', 'utility', 'living'].map(t => floor.rooms.find(r => r.type === t)).find(Boolean) || floor.rooms[0], pd = mainDoor(floor, pr), pb = inner(floor, pr), tgt = pd ? [pd.c[0] + (pd.side === 'N' || pd.side === 'S' ? pb.w : 0), pd.c[1]] : [pb.x, pb.y];
    if (isBase(d, floor)) { m.panel = { ...wallSpot(floor, pr, tgt, taken, { win: 'none', gap: 450, corner: 250 }), room: pr }; m.tel = { ...wallSpot(floor, pr, [m.panel.x, m.panel.y], taken, { win: 'none', gap: 480, corner: 250 }), room: pr }; }
    // 약전
    const W = (room, kind, target, o = {}) => m.weak.push({ ...wallSpot(floor, room, target, taken, { win: 'low', gap: 230 }), room, kind, ...o });
    const boiler = list.find(q => q.type === 'boiler'), bigA = 150, home = !U || U.kind === 'home';
    for (const r of floor.rooms) {
      if (r.type === 'void' || r.type === 'lift') continue; const b = inner(floor, r), A = b.w * b.h / 1e6, tv = m.outlets.find(o => o.room === r && o.name === 'TV'), g = m.outlets.find(o => o.room === r && o.kind === 'g');
      if (r.type === 'living') { if (tv) { W(r, 'TV', [tv.x, tv.y]); W(r, 'LAN', [tv.x, tv.y]); } const s = m.switches.find(q => q.of === r); W(r, 'WP', s ? [s.x, s.y] : [b.x, b.y]); m.weak.push({ kind: 'AP', x: b.x + b.w / 2, y: b.y + b.h * .3, room: r, ceil: 1 }); }
      if (['master', 'bed', 'study'].includes(r.type) && g) { W(r, 'LAN', [g.x, g.y]); if (r.type === 'master') W(r, 'TV', [g.x, g.y]); }
      if (home && ['living', 'master', 'bed', 'study', 'bath', 'dress'].includes(r.type)) { const s = m.switches.find(q => q.of === r); if (s) W(s.room, 'T', [s.x, s.y], { of: r }); }
      if ((r.type === 'shop' || r.type === 'office') && g) { W(r, 'LAN', [g.x, g.y]); m.weak.push({ kind: 'AP', x: b.x + b.w / 2, y: b.y + b.h * .3, room: r, ceil: 1 }); }
      if ((r.type === 'entry' || r.type === 'core') && !floor.index) { const e = openingsOf(floor, r).find(q => q.w.ext && q.o.kind === 'door'); if (e) { const s = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[e.side], k = e.o.w / 2 + 250, T = e.w.thick / 2, h = e.w.dir === 'h'; m.weak.push({ kind: 'DP', x: e.c[0] + (h ? k : s[0] * T), y: e.c[1] + (h ? s[1] * T : k), n: s, room: r, outdoor: true }); } }
      // 감지기: 욕실 제외 구획된 실마다(150㎡ 넘으면 추가)
      if (!['bath', 'void', 'stairs'].includes(r.type) || r.type === 'stairs') { const n = Math.max(1, Math.ceil(A / bigA)); for (let i = 0; i < n; i++) m.weak.push({ kind: ['kitchen', 'utility', 'boiler'].includes(r.type) ? 'H' : 'S', x: b.x + b.w * (i + .5) / n, y: b.y + b.h / 2, room: r, ceil: 1 }); }
      if (boiler?.room === r && /가스/.test(project.house.finishes.heating || '')) m.weak.push({ kind: 'CO', x: boiler.x + boiler.n[0] * 700, y: boiler.y + boiler.n[1] * 700, room: r, ceil: 1 });
    }
    const ex = floor.rooms.find(r => r.type === 'kitchen') || floor.rooms.find(r => r.type === 'hall') || floor.rooms[0]; W(ex, 'EX', mainDoor(floor, ex)?.c || [ex.x, ex.y]);
    out.push(m);
  }
  return { floors: out, ...circuits(project, d, out) };
}

/** 회로 나누기 + 부하 계산 */
function circuits(project, d, floors) {
  const cs = [], multi = floors.length > 1, site = project.site; const add = (use, va, o) => { const c = { no: 'C' + (cs.length + 1), use, va, ...o }; cs.push(c); return c; };
  const LIGHT = { br: '16A', sens: '30mA', wire: 'HFIX 2.5㎟×2, 접지 2.5㎟' }, GEN = { br: '20A', sens: '30mA', wire: 'HFIX 2.5㎟×2, 접지 2.5㎟' };
  for (const m of floors) { // 조명: 층마다, 거실·주방 쪽과 침실 쪽으로 나눠 한쪽이 꺼져도 어둡지 않게
    const pub = m.lights.filter(l => ['living', 'kitchen', 'entry', 'hall', 'stairs', 'shop', 'office', 'core'].includes(l.room.type)), pri = m.lights.filter(l => !pub.includes(l));
    for (const [n, ls] of [[d.unit ? { home: '거실·주방', shop: '매장', common: '계단·복도' }[d.unit.kind] : '공용부', pub], [d.unit && d.unit.kind !== 'home' ? '화장실·창고' : '침실·욕실', pri]]) if (ls.length) { const c = add(`전등 ${multi ? m.floor.name + ' ' : ''}${n}`, sum(ls, l => l.W), { ...LIGHT, cnt: `등 ${ls.length}`, kind: 'light' }); ls.forEach(l => { l.c = c; }); }
  }
  for (const m of floors) { // 일반 콘센트: 방 단위로 묶되 회로당 8개(2구 기준) 이하
    let cur = null; for (const r of m.floor.rooms) { const os = m.outlets.filter(o => o.room === r && !o.ded); if (!os.length) continue; if (!cur || cur.k + os.length > 8) cur = { c: add('', 0, { ...GEN, kind: 'out' }), k: 0, rs: [] }; cur.k += os.length; cur.rs.push(r.name); cur.c.va += sum(os, o => o.va); cur.c.use = `콘센트 ${multi ? m.floor.name + ' ' : ''}${cur.rs.join('·')}`; cur.c.cnt = `${cur.k}개소`; os.forEach(o => { o.c = cur.c; }); }
  }
  const all = floors.flatMap(m => m.outlets), names = [...new Set(all.filter(o => o.ded).map(o => o.ded === '욕실' ? '욕실|' + o.room.id : o.ded))];
  for (const key of names) { const [n, rid] = key.split('|'), os = all.filter(o => o.ded === n && (!rid || o.room.id === rid)); if (!os.length) continue;
    const va = sum(os, o => o.va), big = n === '인덕션', wet = n === '욕실', c = add((big ? '인덕션(전용)' : rid ? (multi ? floors.find(m => m.outlets.includes(os[0])).floor.name + ' ' : '') + os[0].room.name : n) + (/에어컨|세탁|냉장고|식기/.test(n) ? '(전용)' : wet || n === '외부' ? ' 콘센트' : ''), va, { br: big ? '32A' : '20A', sens: wet ? '15mA' : '30mA', wire: big ? 'HFIX 6㎟×2, 접지 6㎟' : GEN.wire, cnt: `${os.length}개소`, kind: 'ded' }); os.forEach(o => { o.c = c; }); }
  const common = !d.unit || d.host;
  if (common && /정화조|오수|개인/.test(site.sewer || '')) add('정화조·오수처리 송풍기(외부)', 100, { ...GEN, cnt: '1', kind: 'ded' });
  if (common && /지하수|관정/.test(site.water || '')) add('지하수 펌프(외부)', 750, { ...GEN, cnt: '1', kind: 'ded' });
  if (d.unit?.kind === 'common') { add('비상등·유도등', 100, { ...LIGHT, cnt: `등 ${sum(floors, m => m.lights.filter(l => l.em).length)}`, kind: 'ded' }); add('자동화재탐지·인터폰·CCTV(협의)', 300, { ...GEN, cnt: '1식', kind: 'ded' }); }
  if (liftOf(d)) add('엘리베이터(전용)', LIFT.kw * 1000, { br: LIFT.breaker + 'A', sens: '30mA', wire: 'HFIX 6㎟×2, 접지 6㎟', cnt: '1', kind: 'ded', lift: true }); // 단상 220V 제품으로 본 어림값. 3상 제품이면 업체 값으로 바꾼다
  add('예비', 0, { br: '20A', sens: '30mA', wire: '-', cnt: '-', kind: 'spare' }); add('예비(전기차·태양광 협의)', 0, { br: '-', sens: '-', wire: '-', cnt: '-', kind: 'spare' });
  const total = sum(cs, c => c.va), demand = Math.min(total, 3000) + Math.max(0, total - 3000) * .4, amp = demand / 220, main = [40, 50, 60, 75, 100, 125].find(a => a >= amp * 1.25) || 150;
  return { circuits: cs, load: { total, demand, amp, main, kw: Math.max(5, Math.ceil(demand / 1000)), feeder: main <= 50 ? '16㎟' : main <= 75 ? '25㎟' : '35㎟' } };
}
const sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
export { sum };
