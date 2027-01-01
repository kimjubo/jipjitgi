// 여러 집·가게 건물을 세대마다 작은 집 하나로 나눠 설비·전기 계산(elec.js, pipe.js)에 넣는다. 단독주택이면 null.
import { bboxOf } from '../../core/model.js';
import { manyUnits } from '../units.js';
const memo = new WeakMap();
/** → [{...d, unit, floors:[그 세대 방·벽만]}] | null. 방 객체는 원본 그대로라 도면에서 바로 쓸 수 있다 */
export function subsOf(d) {
  if (d.unit) return null; if (memo.has(d)) return memo.get(d); const us = manyUnits(d);
  const host = us?.find(u => u.kind === 'common') || us?.[0]; // 정화조·펌프처럼 건물에 하나인 것은 공용(없으면 첫 집) 몫
  const out = us && us.map(u => { const ids = new Set(u.rooms.map(r => r.f.index + ':' + r.id)); return { ...d, unit: u, host: u === host, floors: d.floors.map(f => { const rooms = f.rooms.filter(r => ids.has(f.index + ':' + r.id)); if (!rooms.length) return { ...f, rooms: [], walls: [], rects: [], loops: [], real: f };
    const rects = rooms.map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h })); return { ...f, rooms, rects, bbox: bboxOf(rects), walls: f.walls.filter(w => w.rooms.some(id => ids.has(f.index + ':' + id))), real: f }; }) }; });
  memo.set(d, out); return out;
}
/** 그 세대에서 가장 낮은 층인가. 단독주택은 예전대로 1층 */
export const isBase = (d, floor) => d.unit ? floor.index === d.unit.floor : !floor.index;
export const isHome = d => !d.unit || d.unit.kind === 'home';
/** 세대마다 계산한 [{floor, …}] 를 층별로 모은다 → [{floor:원본, parts:[{unit, …}]}] */
export function byFloor(d, lists) { return d.floors.map(f => ({ floor: f, parts: lists.flat().filter(x => x.floor.index === f.index).map(x => ({ ...x, floor: f })) })).filter(x => x.parts.length); }
