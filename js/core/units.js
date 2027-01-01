// 건물을 집(세대)·가게·공용으로 나눈다. 따로 저장하지 않고 평면에서 읽는다: 현관문과 유리문이 집의 경계다.
// 같은 자리 계단은 위아래를 잇는다. '공용 복도'(core)가 든 덩어리는 공용, 점포·사무실만 있으면 가게, 나머지는 집.
const EDGE = /^(현관문|유리문)$/, hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
const SHOP = ['shop', 'office'], LIVE = ['living', 'bed', 'master', 'kitchen', 'study'];
/**
 * d = derive(project) → [{id, kind:'home'|'shop'|'common', name, floor:가장 낮은 층 index, floors:[index], rooms:[{...방, f:층}], area:㎡(벽 중심선), beds, baths, outside:바깥으로 바로 나가는 문이 있나}]
 * 집 이름은 '201호'처럼 층+순서, 한 집뿐이면 '집'. 가게는 '가게 1'
 */
export function unitsOf(d) {
  const all = d.floors.flatMap(f => f.rooms.filter(r => r.type !== 'void').map(r => ({ ...r, f }))), key = (i, id) => i + ':' + id, up = new Map(all.map(r => [key(r.f.index, r.id), key(r.f.index, r.id)])), root = k => { while (up.get(k) !== k) k = up.get(k); return k; }, join = (a, b) => { if (up.has(a) && up.has(b)) up.set(root(a), root(b)); };
  for (const f of d.floors) for (const w of f.walls) if (w.rooms[0] && w.rooms[1] && w.openings.some(o => o.kind !== 'window' && !EDGE.test(o.style))) join(key(f.index, w.rooms[0]), key(f.index, w.rooms[1]));
  for (const r of all) if (r.type === 'stairs' || r.type === 'lift') for (const q of all) if (q.type === r.type && q.f.index === r.f.index + 1 && hit(r, q)) join(key(r.f.index, r.id), key(q.f.index, q.id));
  const groups = new Map(); for (const r of all) { const k = root(key(r.f.index, r.id)); (groups.get(k) || groups.set(k, []).get(k)).push(r); }
  const out = [...groups.values()].map(rooms => { const T = rooms.map(r => r.type), floors = [...new Set(rooms.map(r => r.f.index))].sort((a, b) => a - b), kind = T.includes('core') ? 'common' : T.some(t => SHOP.includes(t)) && !T.some(t => ['bed', 'master', 'living'].includes(t)) ? 'shop' : T.some(t => LIVE.includes(t)) ? 'home' : 'common', ids = new Set(rooms.map(r => key(r.f.index, r.id)));
    return { kind, rooms, floor: floors[0], floors, area: rooms.reduce((s, r) => s + r.area, 0), beds: T.filter(t => ['bed', 'master', 'study'].includes(t)).length, baths: T.filter(t => t === 'bath').length, outside: d.floors.some(f => f.walls.some(w => w.ext && ids.has(key(f.index, w.rooms.find(Boolean))) && w.openings.some(o => o.kind === 'door'))) }; });
  const main = u => u.rooms.filter(r => r.f.index === u.floor).reduce((a, r) => [Math.min(a[0], r.x), Math.min(a[1], r.y)], [1e9, 1e9]); out.sort((a, b) => ['shop', 'home', 'common'].indexOf(a.kind) - ['shop', 'home', 'common'].indexOf(b.kind) || a.floor - b.floor || main(a)[0] - main(b)[0] || main(a)[1] - main(b)[1]);
  const homes = out.filter(u => u.kind === 'home'), count = {}; let s = 0, c = 0;
  for (const u of out) { if (u.kind === 'shop') u.name = '가게 ' + ++s; else if (u.kind === 'common') u.name = c++ ? '공용 ' + c : '공용'; else u.name = homes.length === 1 && !out.some(v => v.kind === 'shop') ? '집' : `${u.floor + 1}${String(count[u.floor] = (count[u.floor] || 0) + 1).padStart(2, '0')}호`; u.id = u.kind + '-' + u.name; }
  return out;
}
/** 방 id → 그 방이 든 집·가게. 방 id 는 층마다 다르다 */
export const unitIndex = units => new Map(units.flatMap(u => u.rooms.map(r => [r.id, u])));
/** {homes, shops, common:공용 면적, homeArea, shopArea, homeFloors:집으로 쓰는 층수} */
export function unitSummary(units) { const of = k => units.filter(u => u.kind === k), sum = l => l.reduce((s, u) => s + u.area, 0); return { homes: of('home'), shops: of('shop'), commons: of('common'), homeArea: sum(of('home')), shopArea: sum(of('shop')), commonArea: sum(of('common')), homeFloors: new Set(of('home').flatMap(u => u.floors)).size }; }
/** 필로티: 위층이 있는데 아래층이 비어 기둥으로 받치는 1층 자리 → {rects, area:㎡, posts:[[x,y]] mm}. 위층 겨우 내민 것(0.6m 이하)은 안 친다 */
export function pilotiOf(d, unionRects) {
  const lo = d.floors[0], hi = d.floors[1]; if (!hi) return { rects: [], area: 0, posts: [] }; const rects = unionRects(hi.rects, lo.rects).filter(r => Math.min(r.w, r.h) > 600), posts = new Map(), wallAt = (x, y) => lo.rects.some(r => x >= r.x - 300 && x <= r.x + r.w + 300 && y >= r.y - 300 && y <= r.y + r.h + 300);
  for (const r of rects) { const nx = Math.max(1, Math.ceil(r.w / 6500)), ny = Math.max(1, Math.ceil(r.h / 6500)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = r.x + r.w * i / nx, y = r.y + r.h * j / ny; if (!wallAt(x, y)) posts.set(`${Math.round(x / 500)},${Math.round(y / 500)}`, [x, y]); } }
  return { rects, area: rects.reduce((s, r) => s + r.w * r.h, 0) / 1e6, posts: [...posts.values()] };
}
/** 모든 층을 덮는 상자. 필로티는 위층이 더 크니 1층 크기만 보면 안 된다 */
export function boxOf(d) { const B = d.floors.filter(f => f.rooms.length).map(f => f.bbox), x = Math.min(...B.map(b => b.x)), y = Math.min(...B.map(b => b.y)); return B.length ? { x, y, w: Math.max(...B.map(b => b.x + b.w)) - x, h: Math.max(...B.map(b => b.y + b.h)) - y } : d.floors[0]?.bbox; }
