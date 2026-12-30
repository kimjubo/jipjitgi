// 땅 그림 밑에 까는 그림(지적도·위성사진)의 자리 계산. 순수 함수(DOM 금지).
// 자리 {x, y, mm, rot}: 그림 왼쪽 위 모서리의 땅 좌표(mm), 1픽셀이 몇 mm인지, 시계방향 각도
export const IMG = { id: '', w: 0, h: 0, x: 0, y: 0, mm: 100, rot: 0, op: .7, show: true, scaled: false, turn: null };
const rotv = (x, y, deg) => { const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [x * c - y * s, x * s + y * c]; };
/** 그림 점(px) → 땅 좌표 */
export const toLand = (o, [px, py]) => { const q = rotv(px * o.mm, py * o.mm, o.rot); return [o.x + q[0], o.y + q[1]]; };
export const corners = o => [[0, 0], [o.w, 0], [o.w, o.h], [0, o.h]].map(q => toLand(o, q));
const center = o => toLand(o, [o.w / 2, o.h / 2]);
/** 가운데를 at에 두고 바꾼 값을 적용 */
export function place(o, more = {}, at = center(o)) { const q = { ...o, ...more }, c = center({ ...q, x: 0, y: 0 }); return { ...q, x: at[0] - c[0], y: at[1] - c[1] }; }
/** 두 점(px) 사이가 실제로 metres일 때 1픽셀의 mm. 못 구하면 null */
export function scaleOf(a, b, metres) { const px = Math.hypot(a[0] - b[0], a[1] - b[1]); return px >= 5 && metres > 0 && Number.isFinite(metres) ? metres * 1000 / px : null; }
export const mid = P => [P.reduce((s, q) => s + q[0], 0) / P.length, P.reduce((s, q) => s + q[1], 0) / P.length];
export const landKey = s => JSON.stringify([s.poly, s.north]);
const pose = ({ x, y, rot }) => ({ x, y, rot });
/** 땅을 o점 둘레로 deg 돌릴 때 그림도 같이. 되돌리기는 그림 자리를 안 되돌리니까 앞뒤 자리를 적어 둔다 */
export function turnWith(o, deg, [ox, oy], before, after) { const v = rotv(o.x - ox, o.y - oy, deg), q = { ...o, x: ox + v[0], y: oy + v[1], rot: o.rot + deg }; return { ...q, turn: { a: { key: before, ...pose(o) }, b: { key: after, ...pose(q) } } }; }
/** 되돌리기·다시하기 뒤 땅 모양이 돌리기 앞뒤와 같으면 그 자리로. 바꿀 게 없으면 null */
export function followTurn(o, key) { const t = o.turn; if (!t) return null; const same = (p, q) => p.x === q.x && p.y === q.y && p.rot === q.rot, [to, from] = key === t.a.key ? [t.a, t.b] : key === t.b.key ? [t.b, t.a] : []; return to && same(o, from) ? { ...o, ...pose(to) } : null; }
