// 평면 견본 만들개. 방은 숫자로, 문·창은 "어느 방과 어느 방 사이"로 적으면 defaultProject().house 형태로 풀어 준다.
// 이렇게 적으면 방을 옮겨도 문이 벽을 따라간다. 단위 mm, x=동, y=남.
import { ROOM_TYPES } from '../../core/model.js';

const EPS = 1, EDGE = 200; // EDGE: 문이 벽 모서리에서 떨어지는 기본 거리(문틀·벽 두께 자리)
/** 두 방이 맞닿은 벽 구간 → {dir, at, a, b}. 안 닿으면 오류 */
function shared(A, B) {
  const ox = [Math.max(A.x, B.x), Math.min(A.x + A.w, B.x + B.w)], oy = [Math.max(A.y, B.y), Math.min(A.y + A.h, B.y + B.h)];
  for (const [p, q] of [[A, B], [B, A]]) {
    if (Math.abs(p.y + p.h - q.y) < EPS && ox[1] - ox[0] > EPS) return { dir: 'h', at: q.y, a: ox[0], b: ox[1] };
    if (Math.abs(p.x + p.w - q.x) < EPS && oy[1] - oy[0] > EPS) return { dir: 'v', at: q.x, a: oy[0], b: oy[1] };
  }
  throw new Error(`${A.name}·${B.name} 안 맞닿음`);
}
/** 구간 안의 자리. 's'=시작(서·북)쪽 끝, 'e'=끝(동·남)쪽, 숫자=구간 시작부터 중심까지, 없으면 가운데 */
const spot = (s, w, at) => at === 's' ? s.a + w / 2 + EDGE : at === 'e' ? s.b - w / 2 - EDGE : typeof at === 'number' ? s.a + at : (s.a + s.b) / 2;
const side = (r, f) => f === 'N' ? { dir: 'h', at: r.y, a: r.x, b: r.x + r.w } : f === 'S' ? { dir: 'h', at: r.y + r.h, a: r.x, b: r.x + r.w } : f === 'W' ? { dir: 'v', at: r.x, a: r.y, b: r.y + r.h } : { dir: 'v', at: r.x + r.w, a: r.y, b: r.y + r.h };

/** 창 규격. [모양, 높이, 창턱] */
const WIN = {
  big: ['미서기창', 2100, 100],   // 거실 바닥창
  pane: ['미서기창', 1500, 700],   // 침실
  high: ['미서기창', 1300, 900],  // 2층 침실(추락 방지로 창턱 0.9m)
  cook: ['미서기창', 900, 1200],  // 싱크대 앞
  tilt: ['프로젝트창', 1200, 900],
  bath: ['프로젝트창', 600, 1600],
  fix: ['고정창', 2100, 100],
  show: ['고정창', 2300, 100]     // 가게 앞 통유리. 층고가 높은 1층에만
};
const DOOR = { hinge: '여닫이문', slide: '미닫이문', front: '현관문', mid: '중문', glass: '유리문' };

/**
 * floor(번호, 방들, 문·창들, 설정)
 * 방: [열쇠, 이름, 종류, x, y, w, h]
 * 문·창: ['hinge'|'slide'|'mid', 방, 방, 폭, 자리, flip] · ['open', 방, 방, 폭(없으면 양끝 200 남김), 자리]
 *        ['front', 방, 방, 폭, 자리] = 공용 복도와 집 사이 현관문(집의 경계) · ['glass', 방, 'S', 1800] = 가게 유리문
 *        ['front'|'hinge'|'slide', 방, 'N|S|E|W', 폭, 자리] · ['big'|'mid'|…, 방, 'N|S|E|W', 폭, 자리, 높이, 창턱]
 */
export function floor(n, rooms, items, { height = 2900, ceiling = 2400 } = {}) {
  const pre = n > 1 ? 'f' + n : '', by = {}, count = { d: 0, o: 0, w: 0 };
  const out = rooms.map(([key, name, type, x, y, w, h], i) => { if (!ROOM_TYPES[type]) throw new Error('모르는 방 종류 ' + type); return (by[key] = { id: `${pre}r${i + 1}`, name, type, x, y, w, h }); });
  const openings = items.map(([kind, a, b, width, at, p6, p7]) => {
    const A = by[a]; if (!A) throw new Error('없는 방 ' + a);
    const ext = 'NSEW'.includes(b), seg = ext ? side(A, b) : shared(A, by[b] || (() => { throw new Error('없는 방 ' + b); })());
    const len = seg.b - seg.a, win = WIN[kind], w = width || (kind === 'open' ? len - 400 : 900), c = spot(seg, w, at), t = win ? 'w' : kind === 'open' ? 'o' : 'd';
    return { id: `${pre}${t}${++count[t]}`, kind: win ? 'window' : kind === 'open' ? 'open' : 'door', style: win ? win[0] : kind === 'open' ? '오픈' : DOOR[kind],
      x: seg.dir === 'h' ? c : seg.at, y: seg.dir === 'h' ? seg.at : c, dir: seg.dir, w, h: win ? p6 || win[1] : kind === 'open' ? ceiling : 2100, sill: win ? p7 ?? win[2] : 0, flip: win ? 0 : p6 || 0 };
  });
  return { id: 'f' + n, name: n + '층', height, ceiling, rooms: out, openings };
}

/** house 껍데기. 안 적은 칸은 앱 기본값과 같고, 기초 깊이만 앱 구조 점검의 중부2 동결심도 가정(1.0m)에 맞췄다 */
export function house(floors, { use = 'house', system = '목구조', pos = { x: 4000, y: 5000 }, roof = {}, foundation = {}, finishes = {} } = {}) {
  return { use, system, pos, floors,
    roof: { type: '박공', pitch: 0.4, overhang: 600, ridge: 'x', low: 'S', ...roof },
    foundation: { type: '매트기초', height: 400, depth: 1000, thick: 300, ...foundation },
    finishes: { ext: '시멘트사이딩', extColor: '#f2f0ea', roof: '컬러강판', roofColor: '#3a3d42', floor: '강마루', wall: '실크벽지', heating: '가스보일러 온수난방', ...finishes } };
}
